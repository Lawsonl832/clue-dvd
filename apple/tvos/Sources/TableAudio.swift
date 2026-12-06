import AVFoundation
import Observation

/// The web host's looping menu music, plus read-aloud narration. Ashe and Inspector Brown lines are
/// voiced by the server's `/api/tts`; anything it cannot voice uses Apple's built-in British voice.
@Observable @MainActor final class TableAudio: NSObject, AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    enum Role: String { case butler, inspector }
    enum Narration: String { case idle, loading, speaking, paused }
    private enum Voice: String { case none, server, system }

    private static let musicKey = "ClueMusicEnabled"
    // Matches the web host (App.tsx): 0.35 with a short fade.
    private static let fullVolume: Float = 0.35
    private static let duckedVolume: Float = 0.07
    private static let fade: TimeInterval = 0.55

    var musicEnabled = UserDefaults.standard.object(forKey: musicKey) as? Bool ?? true {
        didSet {
            UserDefaults.standard.set(musicEnabled, forKey: Self.musicKey)
            updateMusic()
        }
    }
    private(set) var narration = Narration.idle { didSet { updateMusic() } }
    private var voice = Voice.none
    private var musicState = "off"
    /// Announcements that pause the music, as the web game page does.
    private var held = false
    private var foreground = true

    @ObservationIgnored private var music: AVAudioPlayer?
    @ObservationIgnored private var recording: AVAudioPlayer?
    @ObservationIgnored private let synthesizer = AVSpeechSynthesizer()
    @ObservationIgnored private var utterance: AVSpeechUtterance?
    @ObservationIgnored private var request: Task<Void, Never>?
    @ObservationIgnored private var pauseTask: Task<Void, Never>?

    var isNarrating: Bool { narration != .idle }
    var status: String { "music=\(musicState) narration=\(narration.rawValue) voice=\(voice.rawValue)" }

    override init() {
        super.init()
        synthesizer.delegate = self
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        if let url = Bundle.main.url(forResource: "menu", withExtension: "mp3") {
            music = try? AVAudioPlayer(contentsOf: url)
            music?.numberOfLoops = -1
            music?.volume = 0
        }
    }

    func start() { updateMusic() }

    func holdMusic(_ hold: Bool) {
        held = hold
        updateMusic()
    }

    func setForeground(_ active: Bool) {
        foreground = active
        if !active { stopNarration() }
        updateMusic()
    }

    private func updateMusic() {
        guard let music else { return }
        pauseTask?.cancel()
        guard musicEnabled, foreground, !held else {
            musicState = musicEnabled ? "paused" : "off"
            // Leaving the app or switching music off is immediate; announcements fade.
            if !foreground || !music.isPlaying {
                music.pause()
                music.volume = 0
                return
            }
            music.setVolume(0, fadeDuration: Self.fade)
            pauseTask = Task { [weak self] in
                try? await Task.sleep(for: .seconds(Self.fade))
                if !Task.isCancelled { self?.music?.pause() }
            }
            return
        }
        let ducked = narration == .loading || narration == .speaking
        if !music.isPlaying { music.play() }
        musicState = !music.isPlaying ? "unavailable" : ducked ? "ducked" : "playing"
        music.setVolume(ducked ? Self.duckedVolume : Self.fullVolume, fadeDuration: Self.fade)
    }

    /// Starts reading `text`; pressed again it pauses, then resumes.
    func toggleNarration(_ text: String, role: Role?, session: HostSession?, code: String? = nil) {
        switch narration {
        case .speaking:
            if let recording { recording.pause() } else { synthesizer.pauseSpeaking(at: .word) }
            narration = .paused
        case .paused:
            if let recording { recording.play() } else { synthesizer.continueSpeaking() }
            narration = .speaking
        case .loading:
            stopNarration()
        case .idle:
            guard !text.isEmpty else { return }
            guard let role, let session, let token = session.read("host") else { return speak(text) }
            narration = .loading
            request = Task { [weak self] in
                let api = TableAPI(origin: Self.speechOrigin(session.origin))
                let data = try? await api.speech(text, role: role.rawValue, code: code ?? session.code, token: token)
                guard !Task.isCancelled, let self else { return }
                if let data, self.play(data) { return }
                self.speak(text)
            }
        }
    }

    func stopNarration() {
        request?.cancel()
        request = nil
        recording?.stop()
        recording = nil
        utterance = nil
        synthesizer.stopSpeaking(at: .immediate)
        if narration != .idle { narration = .idle }
    }

    private static func speechOrigin(_ origin: URL) -> URL {
        #if DEBUG && targetEnvironment(simulator)
        if let value = ProcessInfo.processInfo.environment["CLUE_TEST_TTS_ORIGIN"], let url = URL(string: value) {
            return url
        }
        #endif
        return origin
    }

    private func play(_ data: Data) -> Bool {
        guard let player = try? AVAudioPlayer(data: data) else { return false }
        player.delegate = self
        guard player.play() else { return false }
        recording = player
        voice = .server
        narration = .speaking
        return true
    }

    private func speak(_ text: String) {
        let next = AVSpeechUtterance(string: text)
        next.voice = AVSpeechSynthesisVoice(language: "en-GB")
        next.rate = AVSpeechUtteranceDefaultSpeechRate * 0.88
        utterance = next
        voice = .system
        narration = .speaking
        synthesizer.speak(next)
    }

    private func finished(_ id: ObjectIdentifier) {
        if let recording, ObjectIdentifier(recording) == id { self.recording = nil }
        else if let utterance, ObjectIdentifier(utterance) == id { self.utterance = nil }
        else { return }
        narration = .idle
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        let id = ObjectIdentifier(player)
        Task { @MainActor [weak self] in self?.finished(id) }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in self?.finished(id) }
    }
}
