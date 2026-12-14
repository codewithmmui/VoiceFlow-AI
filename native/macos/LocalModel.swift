import Foundation

struct LocalModel {
    let binary: URL
    let model: URL

    static func configured(_ defaults: UserDefaults = .standard) -> Self? {
        guard let binaryPath = defaults.string(forKey: "WhisperBinary"),
              let modelPath = defaults.string(forKey: "WhisperModel"),
              (binaryPath as NSString).isAbsolutePath, (modelPath as NSString).isAbsolutePath,
              FileManager.default.isExecutableFile(atPath: binaryPath),
              FileManager.default.isReadableFile(atPath: modelPath) else { return nil }
        return Self(binary: URL(fileURLWithPath: binaryPath), model: URL(fileURLWithPath: modelPath))
    }

    func process(recording: URL) -> Process {
        let output = recording.deletingPathExtension()
        let process = Process()
        process.executableURL = binary
        process.arguments = ["-m", model.path, "-f", recording.path, "-l", "auto", "-oj", "-of", output.path]
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        return process
    }

    static func transcript(recording: URL) -> String? {
        struct Output: Decodable {
            struct Segment: Decodable { let text: String }
            let transcription: [Segment]
        }
        let path = recording.deletingPathExtension().appendingPathExtension("json")
        guard let data = try? Data(contentsOf: path), data.count < 1_000_000,
              let response = try? JSONDecoder().decode(Output.self, from: data) else { return nil }
        let text = response.transcription.map { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }.joined(separator: " ")
        return text.isEmpty ? nil : text
    }
}
