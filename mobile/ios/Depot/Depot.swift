import SwiftUI
import SafariServices

// Safari owns the remote session, permissions, payment hand-offs and downloads.
// No script bridge, copied credentials, or bundled copy of the site.
private let origin = "https://darsh-dental-depot.gsmit5605.workers.dev"
#if DEBUG
private let host = "https://mobile-darsh-dental-depot.gsmit5605.workers.dev"
#else
private let host = origin
#endif

struct Destination: Identifiable {
    let id = UUID()
    let path: String
    var url: URL { URL(string: host + path)! }
}

struct Browser: UIViewControllerRepresentable {
    let url: URL
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    @Environment(\.dismiss) private var dismiss
    final class Coordinator: NSObject, SFSafariViewControllerDelegate {
        let owner: Browser
        init(_ owner: Browser) { self.owner = owner }
        func safariViewControllerDidFinish(_ controller: SFSafariViewController) { owner.dismiss() }
    }
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let config = SFSafariViewController.Configuration()
        config.barCollapsingEnabled = true
        let browser = SFSafariViewController(url: url, configuration: config)
        browser.delegate = context.coordinator
        return browser
    }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

@main struct DepotApp: App {
    @State private var destination: Destination? = Destination(path: "/")
    var body: some Scene {
        WindowGroup {
            VStack(spacing: 20) {
                Image("Mark").resizable().frame(width: 88, height: 88).clipShape(RoundedRectangle(cornerRadius: 20))
                Text("Darsh Dental Depot").font(.title.bold())
                Button("Open shop") { destination = Destination(path: "/") }
                Button("Products") { destination = Destination(path: "/products") }
                Button("My orders") { destination = Destination(path: "/doctor?tab=orders") }
                ShareLink(item: URL(string: host + "/install")!) { Label("Share installation link", systemImage: "square.and.arrow.up") }
            }
            .buttonStyle(.borderedProminent).tint(.teal).padding()
            .fullScreenCover(item: $destination) { item in Browser(url: item.url).ignoresSafeArea() }
        }
    }
}