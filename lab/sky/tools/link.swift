// What Messages on an iPhone finds behind a shared link: the same part of Apple's system (LinkPresentation) reads it here, on a Mac.
//   swift lab/sky/tools/link.swift https://oradaro.com/now/iss ...
// By hand on one of GitHub's computers: Actions > Oradaro on an iPhone > Run workflow > part: link.
import AppKit
import LinkPresentation

var wrong = 0
for address in CommandLine.arguments.dropFirst() {
    var done = false
    let start = Date(), reader = LPMetadataProvider()
    reader.timeout = 40
    func say(_ ok: Bool, _ text: String) {
        print(ok ? "ok   " : "WRONG", String(format: "%4.1f s", Date().timeIntervalSince(start)), address, text)
        if !ok { wrong += 1 }
        done = true
    }
    reader.startFetchingMetadata(for: URL(string: address)!) { found, error in
        guard let found = found else { return say(false, error.map { "\($0)" } ?? "nothing") }
        let words = "\"\(found.title ?? "")\", opens \(found.url?.absoluteString ?? "nothing")"
        guard let picture = found.imageProvider else { return say(false, words + ", no picture") }
        picture.loadDataRepresentation(forTypeIdentifier: "public.image") { data, error in
            guard let data = data, let image = NSBitmapImageRep(data: data) else { return say(false, words + ", its picture doesn't open: \(error.map { "\($0)" } ?? "")") }
            let shape = Double(image.pixelsWide) / Double(image.pixelsHigh) // it makes our 1200 x 630 smaller, to 1024 x 537
            say(image.pixelsWide > 1000 && abs(shape - 1200.0 / 630) < 0.01, words + ", picture \(image.pixelsWide) x \(image.pixelsHigh), \(data.count) bytes")
        }
    }
    while !done { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
}
print(wrong, "wrong")
exit(wrong == 0 ? 0 : 1)
