import ExpoModulesCore
import Foundation

public final class VoiceFlowKeyboardModule: Module {
    public func definition() -> ModuleDefinition {
        Name("VoiceFlowKeyboard")
        AsyncFunction("prepare") { (text: String) in
            guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, text.count <= 30_000,
                  let group = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.ai.voiceflow.mobile")
            else {
                throw NSError(domain: "VoiceFlowKeyboard", code: 1, userInfo: [
                    NSLocalizedDescriptionKey: "The keyboard app group is unavailable or the text is invalid."
                ])
            }
            let value = PreparedText(text: text, expiresAt: Date().addingTimeInterval(300))
            let file = group.appendingPathComponent("prepared-transcript.json")
            try JSONEncoder().encode(value).write(to: file, options: [.atomic, .completeFileProtection])
        }
    }
}

private struct PreparedText: Codable {
    let text: String
    let expiresAt: Date
}
