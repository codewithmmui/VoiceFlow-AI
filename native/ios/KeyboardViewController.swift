import UIKit

final class KeyboardViewController: UIInputViewController {
    private struct PreparedText: Decodable {
        let text: String
        let expiresAt: Date
    }

    private var used: Date?
    private let status = UILabel()

    override func viewDidLoad() {
        super.viewDidLoad()
        status.text = "Record and prepare a transcript in the VoiceFlow app."
        status.numberOfLines = 0
        status.font = .preferredFont(forTextStyle: .footnote)
        status.adjustsFontForContentSizeCategory = true
        let insert = UIButton(type: .system)
        insert.setTitle("Insert prepared text", for: .normal)
        insert.addTarget(self, action: #selector(insertPrepared), for: .touchUpInside)
        let next = UIButton(type: .system)
        next.setTitle("Next keyboard", for: .normal)
        next.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)

        let stack = UIStackView(arrangedSubviews: [status, insert, next])
        stack.distribution = .fill
        stack.axis = .vertical
        stack.spacing = 8
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            stack.topAnchor.constraint(equalTo: view.topAnchor, constant: 12),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: view.bottomAnchor, constant: -12),
            insert.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            next.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
        ])
    }

    @objc private func insertPrepared() {
        let proxy = textDocumentProxy
        guard proxy.isSecureTextEntry != true else {
            status.text = "Insertion is unavailable in a secure field."
            return
        }
        guard let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.ai.voiceflow.mobile"),
              let data = try? Data(contentsOf: dir.appendingPathComponent("prepared-transcript.json")),
              data.count <= 256_000,
              let item = try? JSONDecoder().decode(PreparedText.self, from: data),
              item.expiresAt > Date(), item.expiresAt != used,
              !item.text.isEmpty else {
            status.text = "No recent prepared text. Return to VoiceFlow to prepare another transcript."
            return
        }
        // Keep the system in control of which text fields can host this extension.
        proxy.insertText(item.text)
        used = item.expiresAt
        status.text = "Prepared text inserted."
    }
}
