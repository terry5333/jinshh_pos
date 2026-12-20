import UIKit
import WebKit
import Network

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = POSController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class POSController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private var web: WKWebView!
    private var home = "https://pos.terry0215.com/pos"
    private var connections: [String: NWConnection] = [:]

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        home = UserDefaults.standard.string(forKey: "posUrl") ?? home
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "warmposPrint")
        let bridge = """
        window.WarmPOSPrinter = { print: function(payload) {
          window.webkit.messageHandlers.warmposPrint.postMessage(payload);
        }};
        """
        config.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.translatesAutoresizingMaskIntoConstraints = false
        let settings = UIButton(type: .system)
        settings.setTitle("POS 網址設定", for: .normal)
        settings.addTarget(self, action: #selector(editUrl), for: .touchUpInside)
        settings.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(settings); view.addSubview(web)
        NSLayoutConstraint.activate([
            settings.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            settings.leadingAnchor.constraint(equalTo: view.leadingAnchor), settings.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            settings.heightAnchor.constraint(equalToConstant: 38),
            web.topAnchor.constraint(equalTo: settings.bottomAnchor), web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor), web.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        loadHome()
    }

    private func loadHome() { if let url = URL(string: home) { web.load(URLRequest(url: url)) } }

    @objc private func editUrl() {
        let alert = UIAlertController(title: "門市 POS 網址", message: nil, preferredStyle: .alert)
        alert.addTextField { field in field.text = self.home; field.keyboardType = .URL; field.autocapitalizationType = .none }
        alert.addAction(UIAlertAction(title: "取消", style: .cancel))
        alert.addAction(UIAlertAction(title: "儲存", style: .default) { _ in
            guard let value = alert.textFields?.first?.text?.trimmingCharacters(in: .whitespacesAndNewlines),
                  let url = URL(string: value), url.scheme == "https", url.host != nil else { return }
            self.home = value; UserDefaults.standard.set(value, forKey: "posUrl"); self.loadHome()
        })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.scheme == "https" && url.host == URL(string: home)?.host { decisionHandler(.allow) }
        else { decisionHandler(.cancel) }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "warmposPrint", message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host == URL(string: home)?.host,
              let payload = message.body as? String, let bytes = payload.data(using: .utf8),
              let data = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let id = data["id"] as? String else { return }
        let portNumber = data["port"] as? Int ?? 9100
        guard let ip = data["ip"] as? String,
              let port = NWEndpoint.Port(rawValue: UInt16(clamping: portNumber)), portNumber > 0, portNumber <= 65535 else {
            finish(id, "IP 或連接埠格式錯誤"); return
        }
        guard let receipt = try? renderReceipt(data) else { finish(id, "圖卡產生失敗"); return }
        let connection = NWConnection(host: NWEndpoint.Host(ip), port: port, using: .tcp)
        connections[id] = connection
        connection.stateUpdateHandler = { [weak self] state in
            guard let self = self else { return }
            switch state {
            case .ready:
                connection.send(content: receipt, completion: .contentProcessed { error in
                    self.finish(id, error == nil ? "" : "無法傳送列印資料")
                })
            case .failed: self.finish(id, "無法連線至出單機，請確認 Wi-Fi 與 IP")
            default: break
            }
        }
        connection.start(queue: .main)
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
            if self?.connections[id] != nil { self?.finish(id, "出單連線逾時") }
        }
    }

    private func finish(_ id: String, _ error: String) {
        guard let connection = connections.removeValue(forKey: id) else {
            if error.isEmpty { return }
            emit(id, error); return
        }
        connection.stateUpdateHandler = nil; connection.cancel(); emit(id, error)
    }

    private func emit(_ id: String, _ error: String) {
        let result = ["id": id, "error": error]
        guard let json = try? JSONSerialization.data(withJSONObject: result), let str = String(data: json, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.dispatchEvent(new CustomEvent('warmpos-print-result',{detail:\(str)}))", completionHandler: nil)
    }

    private func renderReceipt(_ data: [String: Any]) throws -> Data {
        var text = (data["storeName"] as? String ?? "門市") + "\n廚房出單\n"
        if let order = data["order"] as? [String: Any] {
            text += "單號 #\(order["orderNumber"] as? String ?? "")\n"
            text += (order["type"] as? String == "dine-in" ? "內用 \(order["tableNo"] as? String ?? "")" : "外帶") + "\n----------------\n"
            for item in order["items"] as? [[String: Any]] ?? [] {
                text += "\(item["productName"] as? String ?? "") x\(item["quantity"] as? Int ?? 1)\n"
                for mod in item["selectedModifiers"] as? [[String: Any]] ?? [] { text += "  \(mod["optionName"] as? String ?? "")\n" }
                if let note = item["note"] as? String { text += "  \(note)\n" }
            }
            text += "----------------\n合計 NT$\(order["total"] as? Int ?? 0)\n"
        } else { text += "IP 出單機測試\n" }
        let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 24), .foregroundColor: UIColor.black]
        let string = NSAttributedString(string: text, attributes: attrs)
        let bounds = string.boundingRect(with: CGSize(width: 360, height: 16000), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        let height = min(16000, max(80, Int(ceil(bounds.height)) + 48))
        let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
        let image = UIGraphicsImageRenderer(size: CGSize(width: 384, height: height), format: format).image { ctx in
            UIColor.white.setFill(); ctx.cgContext.fill(CGRect(x: 0, y: 0, width: 384, height: height))
            string.draw(with: CGRect(x: 12, y: 8, width: 360, height: height - 16), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        }
        var pixels = [UInt8](repeating: 255, count: 384 * height)
        let space = CGColorSpaceCreateDeviceGray()
        guard let ctx = CGContext(data: &pixels, width: 384, height: height, bitsPerComponent: 8, bytesPerRow: 384, space: space, bitmapInfo: CGImageAlphaInfo.none.rawValue), let cg = image.cgImage else { throw URLError(.cannotCreateFile) }
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: 384, height: height))
        var output = Data([0x1b, 0x40, 0x1d, 0x76, 0x30, 0, 48, 0, UInt8(height & 255), UInt8(height >> 8)])
        for y in 0..<height { for x in stride(from: 0, to: 384, by: 8) {
            var byte: UInt8 = 0
            for k in 0..<8 where pixels[y * 384 + x + k] < 128 { byte |= UInt8(1 << (7 - k)) }
            output.append(byte)
        }}
        output.append(contentsOf: [0x1b, 0x64, 3, 0x1d, 0x56, 0x41, 3])
        return output
    }
}
