import UIKit

/// Profile pictures for the parts the app draws itself (calls and notifications). Kept in the app group, so a call that
/// comes in while the phone has a bad connection still shows the face.
enum Pictures {
    private static let memory = NSCache<NSString, UIImage>()

    private static var folder: URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Store.group) ?? FileManager.default.temporaryDirectory
        let f = base.appendingPathComponent("Library/Caches/pictures", isDirectory: true)
        try? FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        return f
    }

    private static func file(_ url: URL) -> URL {
        let name = (url.path + "?" + (url.query ?? "")).unicodeScalars.map { CharacterSet.alphanumerics.contains($0) ? String($0) : "-" }.joined()
        return folder.appendingPathComponent(String(name.suffix(150)))
    }

    /// Right away if it is on this device
    static func ready(_ url: URL?) -> UIImage? {
        guard let url else { return nil }
        if let i = memory.object(forKey: url.absoluteString as NSString) { return i }
        guard let d = try? Data(contentsOf: file(url)), let i = UIImage(data: d) else { return nil }
        memory.setObject(i, forKey: url.absoluteString as NSString)
        return i
    }

    static func load(_ url: URL?, timeout: TimeInterval = 10) async -> UIImage? {
        guard let url else { return nil }
        if let i = ready(url) { return i }
        guard let (d, r) = try? await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: timeout)),
              (r as? HTTPURLResponse)?.statusCode == 200, let i = UIImage(data: d) else { return nil }
        try? d.write(to: file(url), options: .atomic)
        memory.setObject(i, forKey: url.absoluteString as NSString)
        return i
    }

    #if DEBUG
    static func put(_ i: UIImage?, for url: URL?) {
        guard let i, let url else { return }
        memory.setObject(i, forKey: url.absoluteString as NSString)
        try? i.jpegData(compressionQuality: 0.9)?.write(to: file(url))
    }
    #endif

    /// Logging out
    static func wipe() {
        memory.removeAllObjects()
        try? FileManager.default.removeItem(at: folder)
    }

    /// The square with initials that Nefima shows for people without a picture
    static func initials(_ p: Person, size: CGFloat = 160) -> UIImage {
        let r = UIGraphicsImageRenderer(size: CGSize(width: size, height: size))
        return r.image { c in
            let tint = UIColor(rgb: p.tint)
            UIColor.white.setFill()
            c.fill(CGRect(x: 0, y: 0, width: size, height: size))
            tint.withAlphaComponent(0.18).setFill()
            c.fill(CGRect(x: 0, y: 0, width: size, height: size))
            let text = NSAttributedString(string: p.initials, attributes: [
                .font: UIFont.systemFont(ofSize: size * 0.38, weight: .bold), .foregroundColor: tint.mixed(with: .black, 0.15)])
            let s = text.size()
            text.draw(at: CGPoint(x: (size - s.width) / 2, y: (size - s.height) / 2))
        }
    }
}

extension UIColor {
    convenience init(rgb: UInt32) {
        self.init(red: CGFloat(rgb >> 16 & 0xff) / 255, green: CGFloat(rgb >> 8 & 0xff) / 255, blue: CGFloat(rgb & 0xff) / 255, alpha: 1)
    }

    func mixed(with other: UIColor, _ part: CGFloat) -> UIColor {
        var a = (r: CGFloat(0), g: CGFloat(0), b: CGFloat(0), a: CGFloat(0)), b = a
        getRed(&a.r, green: &a.g, blue: &a.b, alpha: &a.a)
        other.getRed(&b.r, green: &b.g, blue: &b.b, alpha: &b.a)
        return UIColor(red: a.r + (b.r - a.r) * part, green: a.g + (b.g - a.g) * part, blue: a.b + (b.b - a.b) * part, alpha: 1)
    }
}
