import Foundation
import FoundationModels

@Generable
struct Assessment: Codable {
    @Guide(description: "Choose recommend for a clear task, clarify for an important missing decision, or none for incomplete text.", .anyOf(["recommend", "clarify", "none"]))
    var kind: String
    @Guide(description: "What would help the user next, independent of effort.", .anyOf(["discuss", "inspect", "execute"]))
    var interaction: String
    @Guide(description: "Up to three short observable task characteristics.")
    var factors: [String]
    @Guide(description: "The intended outcome in one short sentence.")
    var purpose: String
    @Guide(description: "The work required in one short sentence.")
    var work: String
    @Guide(description: "One value from allowedEfforts, or empty for clarify or none.")
    var effort: String
    @Guide(description: "Why this effort fits the work in one short sentence.")
    var reason: String
    @Guide(description: "One focused question for clarify, otherwise empty.")
    var question: String
}

@main
struct AppleAssessment {
    static func main() async {
        let model = SystemLanguageModel.default
        switch model.availability {
        case .available: break
        case .unavailable(.appleIntelligenceNotEnabled):
            print("disabled")
            return
        case .unavailable(.modelNotReady):
            print("downloading")
            return
        default:
            print("unavailable")
            return
        }
        if CommandLine.arguments.contains("--check") {
            print("available")
            return
        }
        guard let instructions = readLine(), let prompt = readLine() else { return }
        do {
            let session = LanguageModelSession(model: model, instructions: instructions)
            if CommandLine.arguments.contains("--brief") {
                let response = try await session.respond(to: prompt)
                FileHandle.standardOutput.write(try JSONEncoder().encode(response.content))
                return
            }
            let response = try await session.respond(
                to: prompt, generating: Assessment.self,
                options: GenerationOptions(samplingMode: .greedy)
            )
            FileHandle.standardOutput.write(try JSONEncoder().encode(response.content))
        } catch LanguageModelSession.GenerationError.exceededContextWindowSize {
            print("context")
        } catch {
            print("failed")
        }
    }
}
