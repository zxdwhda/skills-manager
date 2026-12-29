import Foundation
import Translation

// A single batch over stdin. Never pass skill content as process arguments.
@main
struct Translate {
    static func main() async {
        guard #available(macOS 26.0, *) else { exit(3) }
        let source = Locale.Language(identifier: "en")
        let target = Locale.Language(identifier: "zh-Hans")
        switch await LanguageAvailability().status(from: source, to: target) {
        case .installed: break
        case .supported: exit(2)
        default: exit(3)
        }

        let session = TranslationSession(installedSource: source, target: target)
        do {
            let input = FileHandle.standardInput.readDataToEndOfFile()
            let texts = try JSONDecoder().decode([String].self, from: input)
            var results = [String?]()
            for text in texts {
                let response = try? await session.translate(text)
                results.append(response?.targetText)
            }
            FileHandle.standardOutput.write(try JSONEncoder().encode(results))
        } catch {
            exit(1)
        }
    }
}
