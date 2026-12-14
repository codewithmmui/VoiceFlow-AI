import AppKit
import AVFoundation
import Carbon

@MainActor
final class DictationAgent: NSObject, NSApplicationDelegate {
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private let panel = NSPanel(
        contentRect: NSRect(x: 0, y: 0, width: 435, height: 57),
        styleMask: [.nonactivatingPanel, .borderless], backing: .buffered, defer: false
    )
    private let label = NSTextField(labelWithString: "")
    private let meter = NSLevelIndicator()
    private lazy var pauseButton = NSButton(title: "Pause", target: self, action: #selector(pause))
    private lazy var stopButton = NSButton(title: "Stop", target: self, action: #selector(finish))
    private lazy var cancelButton = NSButton(title: "Cancel", target: self, action: #selector(cancel))
    private var recorder: AVAudioRecorder?
    private var target: FocusedText?
    private var recordingURL: URL?
    private var model: LocalModel?
    private var process: Process?
    private var timer: Timer?
    private var inferenceTimeout: Timer?
    private var pendingPermission = false
    private var latest: String?
    private var message = "Ready"
    private var hotKey: EventHotKeyRef?
    private var hotKeyHandler: EventHandlerRef?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        item.button?.image = NSImage(systemSymbolName: "waveform", accessibilityDescription: "VoiceFlow AI")
        configurePanel()
        installHandler()
        installShortcut()
        updateMenu()
    }

    private func configurePanel() {
        let bar = NSVisualEffectView()
        bar.material = .hudWindow
        bar.state = .active
        bar.wantsLayer = true
        bar.layer?.cornerRadius = 23
        bar.layer?.masksToBounds = true
        label.font = .monospacedDigitSystemFont(ofSize: 13, weight: .medium)
        label.lineBreakMode = .byTruncatingTail
        label.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        meter.minValue = 0
        meter.maxValue = 1
        meter.setAccessibilityLabel("Microphone level")
        meter.widthAnchor.constraint(equalToConstant: 45).isActive = true
        for button in [pauseButton, stopButton, cancelButton] { button.bezelStyle = .rounded }
        let stack = NSStackView(views: [label, meter, pauseButton, stopButton, cancelButton])
        stack.spacing = 7
        stack.translatesAutoresizingMaskIntoConstraints = false
        bar.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 12),
            stack.trailingAnchor.constraint(equalTo: bar.trailingAnchor, constant: -12),
            stack.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
        ])
        panel.contentView = bar
        panel.level = .floating
        panel.isFloatingPanel = true
        panel.becomesKeyOnlyIfNeeded = true
        panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        panel.isOpaque = false
        panel.backgroundColor = .clear
    }

    private func showPanel(_ text: String) {
        label.stringValue = text
        if let frame = NSScreen.main?.visibleFrame {
            panel.setFrameOrigin(NSPoint(x: frame.midX - panel.frame.width / 2, y: frame.maxY - 83))
        }
        panel.orderFrontRegardless()
    }

    private func installHandler() {
        var keyPressed = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let context = Unmanaged.passUnretained(self).toOpaque()
        let status = InstallEventHandler(GetApplicationEventTarget(), { _, _, pointer in
            guard let pointer else { return OSStatus(eventNotHandledErr) }
            let agent = Unmanaged<DictationAgent>.fromOpaque(pointer).takeUnretainedValue()
            DispatchQueue.main.async { agent.toggle() }
            return noErr
        }, 1, &keyPressed, context, &hotKeyHandler)
        if status != noErr { message = "Could not install the global shortcut handler." }
    }

    private func installShortcut() {
        if let hotKey { UnregisterEventHotKey(hotKey) }
        hotKey = nil
        guard hotKeyHandler != nil else { return }
        let alternate = UserDefaults.standard.bool(forKey: "AlternateShortcut")
        let modifiers = alternate ? UInt32(controlKey | shiftKey) : UInt32(optionKey)
        let status = RegisterEventHotKey(UInt32(kVK_Space), modifiers, EventHotKeyID(signature: 0x56464C4F, id: 1),
                                         GetApplicationEventTarget(), 0, &hotKey)
        message = status == noErr ? "Ready" : "Shortcut unavailable. Choose another shortcut."
    }

    @objc private func alternateShortcut() {
        let defaults = UserDefaults.standard
        defaults.set(!defaults.bool(forKey: "AlternateShortcut"), forKey: "AlternateShortcut")
        installShortcut()
        updateMenu()
    }

    private func updateMenu() {
        let menu = NSMenu()
        let status = NSMenuItem(title: message, action: nil, keyEquivalent: "")
        status.isEnabled = false
        menu.addItem(status)
        menu.addItem(.separator())
        for (title, action) in [
            (recorder == nil ? "Start dictation" : "Stop dictation", #selector(toggle)),
            ("Request Accessibility permission", #selector(requestAccessibility)),
            ("Copy latest result", #selector(copyLatest)),
            ("Use alternate shortcut", #selector(alternateShortcut)),
            ("Quit VoiceFlow AI", #selector(quit))
        ] {
            let command = NSMenuItem(title: title, action: action, keyEquivalent: "")
            command.target = self
            if action == #selector(alternateShortcut) {
                command.state = UserDefaults.standard.bool(forKey: "AlternateShortcut") ? .on : .off
            }
            menu.addItem(command)
        }
        item.menu = menu
    }

    @objc private func requestAccessibility() {
        let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(options)
    }

    @objc private func toggle() {
        if recorder != nil { finish(); return }
        guard process == nil, !pendingPermission else { return }
        guard let focus = FocusedText.current() else {
            setMessage("Focus a supported editable field and grant Accessibility access.")
            return
        }
        guard let model = LocalModel.configured() else {
            setMessage("Configure the whisper.cpp executable and local model.")
            return
        }
        pendingPermission = true
        AVCaptureDevice.requestAccess(for: .audio) { [weak self] allowed in
            DispatchQueue.main.async {
                guard let self else { return }
                self.pendingPermission = false
                guard allowed else { self.setMessage("Microphone permission is required."); return }
                guard focus.isStillFocused() else { self.setMessage("Focus changed. Start again from the target field."); return }
                self.begin(target: focus, model: model)
            }
        }
    }

    private func begin(target: FocusedText, model: LocalModel) {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("voiceflow-\(UUID())", isDirectory: true)
        let file = directory.appendingPathComponent("recording.wav")
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false,
                                                    attributes: [.posixPermissions: 0o700])
            let active = try AVAudioRecorder(url: file, settings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16000,
                AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false
            ])
            active.isMeteringEnabled = true
            guard active.record() else { throw CocoaError(.fileWriteUnknown) }
            self.recorder = active
            self.target = target
            self.model = model
            recordingURL = file
            pauseButton.title = "Pause"
            pauseButton.isEnabled = true
            stopButton.isEnabled = true
            showPanel("Recording · 00:00")
            setMessage("Recording")
            timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.tick() }
            }
        } catch {
            try? FileManager.default.removeItem(at: directory)
            setMessage("Could not start the microphone.")
        }
    }

    private func tick() {
        guard let recorder else { return }
        guard target?.isStillFocused() == true else {
            cancel()
            setMessage("Recording cancelled because focus changed.")
            return
        }
        if recorder.currentTime >= 60 { finish(); return }
        recorder.updateMeters()
        meter.doubleValue = recorder.isRecording ? max(0, min(1, (Double(recorder.averagePower(forChannel: 0)) + 60) / 60)) : 0
        let seconds = Int(recorder.currentTime)
        label.stringValue = String(format: "%@ · %02d:%02d", recorder.isRecording ? "Recording" : "Paused", seconds / 60, seconds % 60)
    }

    @objc private func pause() {
        guard let recorder else { return }
        if recorder.isRecording { recorder.pause(); pauseButton.title = "Resume"; return }
        if recorder.record() { pauseButton.title = "Pause" } else { cancel() }
    }

    @objc private func finish() {
        guard let recorder, let file = recordingURL, let model else { return }
        let duration = recorder.currentTime
        recorder.stop()
        self.recorder = nil
        timer?.invalidate()
        if duration < 0.2 { cancel(); setMessage("Record at least a short phrase."); return }
        pauseButton.isEnabled = false
        stopButton.isEnabled = false
        meter.doubleValue = 0
        showPanel("Transcribing locally")
        let active = model.process(recording: file)
        process = active
        active.terminationHandler = { [weak self] completed in
            DispatchQueue.main.async { self?.completed(completed, file: file) }
        }
        do {
            try active.run()
            inferenceTimeout = Timer.scheduledTimer(withTimeInterval: 120, repeats: false) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.cancel()
                    self?.setMessage("Local transcription timed out.")
                }
            }
        } catch {
            process = nil
            cleanUp()
            setMessage("Could not start whisper.cpp.")
        }
    }

    private func completed(_ child: Process, file: URL) {
        defer { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        guard child === process else { return }
        process = nil
        inferenceTimeout?.invalidate()
        defer { cleanUp() }
        guard child.terminationStatus == 0, let transcript = LocalModel.transcript(recording: file) else {
            setMessage("No usable transcript. Check the model and microphone.")
            return
        }
        latest = transcript
        setMessage(target?.insert(transcript) == true ? "Inserted transcription" : "Use Copy latest result from the menu.")
    }

    @objc private func copyLatest() {
        guard let latest else { setMessage("No transcription to copy."); return }
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(latest, forType: .string)
        setMessage("Copied latest result")
    }

    @objc private func cancel() {
        recorder?.stop()
        recorder = nil
        let running = process
        process = nil
        if running?.isRunning == true { running?.terminate() }
        cleanUp(removeFiles: running == nil)
        setMessage("Cancelled")
    }

    private func cleanUp(removeFiles: Bool = true) {
        timer?.invalidate()
        inferenceTimeout?.invalidate()
        if removeFiles, let directory = recordingURL?.deletingLastPathComponent() {
            try? FileManager.default.removeItem(at: directory)
        }
        recordingURL = nil
        target = nil
        model = nil
        panel.orderOut(nil)
    }

    private func setMessage(_ text: String) { message = text; updateMenu() }
    @objc private func quit() { cancel(); NSApp.terminate(nil) }
}

MainActor.assumeIsolated {
    let application = NSApplication.shared
    let agent = DictationAgent()
    application.delegate = agent
    withExtendedLifetime(agent) { application.run() }
}
