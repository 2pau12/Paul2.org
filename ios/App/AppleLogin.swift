import AuthenticationServices

/// "Continue with Apple": Apple's own sheet. It gives a code that works once; the server trades it for the account.
@MainActor
final class AppleLogin: NSObject {
    private static var open: AppleLogin?        // stays until the sheet is gone
    private var done: CheckedContinuation<[String: Any], Never>?

    /// {code, name}, or {error}: empty when somebody closed the sheet
    static func ask() async -> [String: Any] {
        guard open == nil else { return ["error": ""] }
        let l = AppleLogin()
        open = l
        defer { open = nil }
        return await withCheckedContinuation {
            l.done = $0
            let r = ASAuthorizationAppleIDProvider().createRequest()
            r.requestedScopes = [.fullName, .email]
            let c = ASAuthorizationController(authorizationRequests: [r])
            c.delegate = l
            c.presentationContextProvider = l
            c.performRequests()
        }
    }

    private func finish(_ answer: [String: Any]) {
        done?.resume(returning: answer)
        done = nil
    }
}

extension AppleLogin: ASAuthorizationControllerDelegate {
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let c = authorization.credential as? ASAuthorizationAppleIDCredential, let code = c.authorizationCode else { return finish(["error": ""]) }
        // Apple tells the name only the very first time
        let name = c.fullName.map { PersonNameComponentsFormatter.localizedString(from: $0, style: .default) } ?? ""
        finish(["code": String(decoding: code, as: UTF8.self), "name": name])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        NSLog("Nefima: Apple login: %@", "\(error)")
        let gaveUp = (error as? ASAuthorizationError)?.code == .canceled
        finish(["error": gaveUp ? "" : error.localizedDescription])
    }
}

extension AppleLogin: ASAuthorizationControllerPresentationContextProviding {
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { RootController.shared.view.window ?? ASPresentationAnchor() }
}
