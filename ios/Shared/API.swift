import Foundation

/// The server (PocketBase on api.nefima.com), with the login from the Keychain.
enum API {
    struct Problem: Error {
        let status: Int      // 0 = no connection
        let message: String
    }

    static var base: URL = {
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["NEFIMA_API"], let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://api.nefima.com")!
    }()

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    static func request(_ path: String, _ method: String = "GET", _ body: [String: Any]? = nil, token: String? = Store.token) -> URLRequest {
        var r = URLRequest(url: URL(string: path, relativeTo: base)!.absoluteURL)
        r.httpMethod = body != nil && method == "GET" ? "POST" : method
        if let token { r.setValue(token, forHTTPHeaderField: "Authorization") }
        if let body {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        }
        return r
    }

    /// retry: how often to try again without a connection (a phone that just woke up needs a few seconds)
    @discardableResult
    static func send(_ path: String, _ method: String = "GET", _ body: [String: Any]? = nil, retry: Int = 0, token: String? = Store.token) async throws -> [String: Any] {
        var tries = 0
        while true {
            do {
                let (data, response) = try await session.data(for: request(path, method, body, token: token))
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                let json = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
                guard (200..<300).contains(status) else { throw Problem(status: status, message: json["message"] as? String ?? "") }
                return json
            } catch let p as Problem {
                throw p
            } catch {
                if Task.isCancelled || tries >= retry { throw Problem(status: 0, message: Words.offline) }
                tries += 1
                try? await Task.sleep(nanoseconds: UInt64(min(800 + tries * 700, 3000)) * 1_000_000)
            }
        }
    }

    static func query(_ path: String, _ items: [String: String]) -> String {
        var c = URLComponents()
        c.queryItems = items.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        // PocketBase reads a plus as a space
        return path + "?" + (c.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B")
    }

    static func fileURL(collection: String, record: String, name: String, thumb: String? = nil) -> URL? {
        guard !collection.isEmpty, !record.isEmpty, !name.isEmpty,
              let n = name.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else { return nil }
        return URL(string: "/api/files/\(collection)/\(record)/\(n)" + (thumb.map { "?thumb=" + $0 } ?? ""), relativeTo: base)?.absoluteURL
    }

    /// Dates as the server writes them: 2026-12-22 15:04:05.123Z
    private static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "UTC")
        f.dateFormat = "yyyy-MM-dd HH:mm:ss.SSS'Z'"
        return f
    }()

    static func stamp(_ date: Date) -> String { clock.string(from: date) }
    static func date(_ stamp: String) -> Date? { clock.date(from: stamp.replacingOccurrences(of: "T", with: " ")) }

    /// A new record id in PocketBase's format, made on this device, so sending twice can't store a message twice.
    static func newID() -> String {
        let letters = Array("abcdefghijklmnopqrstuvwxyz0123456789")
        return String((0..<15).map { _ in letters.randomElement()! })
    }
}
