import Foundation

/// The live line to the server while a call rings or runs. The web page has a line of its own, but that one sleeps when
/// the app is closed or the phone is locked. Same protocol as RT in messenger-src/src/data.js.
@MainActor
final class LiveFeed: NSObject {
    private let topics: [String]
    private let onEvent: (String, [String: Any]) -> Void
    private var session: URLSession?
    private var buffer = Data()
    private var running = false
    private var tries = 0

    init(_ topics: [String], _ onEvent: @escaping (String, [String: Any]) -> Void) {
        self.topics = topics
        self.onEvent = onEvent
    }

    func start() {
        guard !running else { return }
        running = true
        connect()
    }

    func stop() {
        running = false
        session?.invalidateAndCancel()
        session = nil
    }

    private func connect() {
        guard running else { return }
        session?.invalidateAndCancel()
        buffer.removeAll()
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 400     // the server ends a quiet line itself after five minutes
        let s = URLSession(configuration: c, delegate: self, delegateQueue: .main)
        session = s
        var r = API.request("/api/realtime", token: nil)
        r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        s.dataTask(with: r).resume()
    }

    private func event(_ block: String) {
        var name = "message", data = ""
        for line in block.split(separator: "\n") {
            if line.hasPrefix("event:") { name = line.dropFirst(6).trimmingCharacters(in: .whitespaces) }
            if line.hasPrefix("data:") { data += line.dropFirst(5).trimmingCharacters(in: .whitespaces) }
        }
        guard let json = try? JSONSerialization.jsonObject(with: Data(data.utf8)) as? [String: Any] else { return }
        if name == "PB_CONNECT" {
            tries = 0
            guard let id = json["clientId"] as? String else { return }
            Task { [topics] in
                _ = try? await API.send("/api/realtime", "POST", ["clientId": id, "subscriptions": topics], retry: 2)
                // whatever happened before the line was open
                self.onEvent("_open", [:])
            }
        } else {
            onEvent(name, json)
        }
    }
}

extension LiveFeed: @preconcurrency URLSessionDataDelegate {
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard session === self.session else { return }
        buffer.append(data)
        let end = Data("\n\n".utf8)
        while let r = buffer.range(of: end) {
            let block = String(decoding: buffer[buffer.startIndex..<r.lowerBound], as: UTF8.self)
            buffer.removeSubrange(buffer.startIndex..<r.upperBound)
            event(block)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard running, session === self.session else { return }
        tries += 1
        let wait = min(8, 0.5 * pow(2, Double(tries)))
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [weak self] in
            guard let self, session === self.session else { return }
            self.connect()
        }
    }
}
