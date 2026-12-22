import CryptoKit
import XCTest

/// The messages in messages.json were locked by the web app's own code. If these open, an iPhone can read what a
/// computer sent, and the other way round.
final class CryptTests: XCTestCase {
    private struct Box { let one, group, names: [[String: String]], lines: [[String]], people: [String: Any] }

    private lazy var box: Box = {
        let u = Bundle(for: Self.self).url(forResource: "messages", withExtension: "json")!
        let o = try! JSONSerialization.jsonObject(with: Data(contentsOf: u)) as! [String: Any]
        return Box(one: o["one"] as! [[String: String]], group: o["group"] as! [[String: String]], names: o["names"] as! [[String: String]],
                   lines: o["lines"] as! [[String]], people: o["people"] as! [String: Any])
    }()

    private func pairs(_ id: String) -> [Store.Pair] { Store.pairs(from: try! JSONSerialization.data(withJSONObject: box.people[id]!)) }

    func testMessagesOfTwoPeople() {
        for m in box.one {
            XCTAssertEqual(Crypt.open(message: m["env"]!, as: m["to"]!, pairs: pairs(m["to"]!)), m["text"], "receiver")
            XCTAssertEqual(Crypt.open(message: m["env"]!, as: m["from"]!, pairs: pairs(m["from"]!)), m["text"], "sender")
        }
    }

    func testGroupMessages() {
        for m in box.group { for id in box.people.keys { XCTAssertEqual(Crypt.open(message: m["env"]!, as: id, pairs: pairs(id)), m["text"], id) } }
    }

    func testSomebodyElseCantRead() {
        XCTAssertNil(Crypt.open(message: box.one[0]["env"]!, as: "ddddddddddddddd", pairs: pairs("ddddddddddddddd")))
        XCTAssertNil(Crypt.open(message: "hello", as: "x", pairs: []))
        XCTAssertNil(Crypt.open(message: box.one[0]["env"]!.replacingOccurrences(of: "A", with: "B"), as: "bbbbbbbbbbbbbbb", pairs: pairs("bbbbbbbbbbbbbbb")))
    }

    func testAnswering() throws {
        let a = pairs("aaaaaaaaaaaaaaa"), b = pairs("bbbbbbbbbbbbbbb"), d = pairs("ddddddddddddddd")
        let one = try Crypt.seal("Tot zo 🙂", to: b[0].pub, from: a[0])
        XCTAssertEqual(Crypt.open(message: one, as: "bbbbbbbbbbbbbbb", pairs: b), "Tot zo 🙂")
        let all = try Crypt.seal("Iedereen er?", group: ["bbbbbbbbbbbbbbb": b[0].pub, "ddddddddddddddd": d[0].pub], me: "aaaaaaaaaaaaaaa", from: a[0])
        for (id, p) in [("aaaaaaaaaaaaaaa", a), ("bbbbbbbbbbbbbbb", b), ("ddddddddddddddd", d)] {
            XCTAssertEqual(Crypt.open(message: all, as: id, pairs: p), "Iedereen er?")
        }
        // read back by the web app's code in ios/CI (see the test log)
        print("SEALED \(one)\nSEALED \(all)")
    }

    func testGroupNames() {
        for n in box.names { XCTAssertEqual(Crypt.groupName(n["meta"]!, key: Data(base64Encoded: n["key"]!)!), n["name"]) }
        XCTAssertNil(Crypt.groupName(box.names[0]["meta"]!, key: Data(repeating: 1, count: 32)))
    }

    func testLinesInNotifications() {
        Store.defaults.set("en", forKey: "lang")
        for l in box.lines { XCTAssertEqual(MessageContent(l[0]).line, l[1]) }
    }
}

final class PersonTests: XCTestCase {
    func testInitialsAndColour() {
        XCTAssertEqual(Person(id: "a", name: "Mila Jansen").initials, "MJ")
        XCTAssertEqual(Person(id: "a", name: "", username: "sam_23").initials, "SA")
        XCTAssertEqual(Person(id: "a", name: "", username: "sam_23").shown, "@sam_23")
        XCTAssertEqual(Person(id: "a", name: "Anna Maria de Wit").initials, "AW")
    }

    func testServerDates() {
        let d = API.date("2026-12-22 15:04:05.123Z")
        XCTAssertNotNil(d)
        XCTAssertEqual(API.stamp(d!), "2026-12-22 15:04:05.123Z")
        XCTAssertEqual(API.newID().count, 15)
    }

    func testQueries() {
        XCTAssertEqual(API.query("/x", ["filter": "a=\"1\"&&b>=\"2+3\""]), "/x?filter=a%3D%221%22%26%26b%3E%3D%222%2B3%22")
    }
}
