//
//  MacOSTTSClient.swift
//  leanring-buddy
//
//  Plays text-to-speech audio using macOS built-in NSSpeechSynthesizer.
//  No network calls or API keys needed — runs entirely on-device.
//

import AppKit
import Foundation

@MainActor
final class MacOSTTSClient: NSObject {
    private let synthesizer: NSSpeechSynthesizer
    /// Continuation used to bridge the delegate callback into async/await.
    /// Set when `speakText` starts and resumed when speech finishes.
    private var speechFinishedContinuation: CheckedContinuation<Void, Never>?

    override init() {
        // Use the system default voice. Users can change this in
        // System Settings > Accessibility > Spoken Content > System Voice.
        self.synthesizer = NSSpeechSynthesizer()
        super.init()
        self.synthesizer.delegate = self
    }

    /// Speaks `text` aloud using the system voice.
    /// Returns when speech finishes or the task is cancelled.
    func speakText(_ text: String) async throws {
        // Stop any in-progress speech before starting a new utterance
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking()
        }

        try Task.checkCancellation()

        await withCheckedContinuation { continuation in
            self.speechFinishedContinuation = continuation
            self.synthesizer.startSpeaking(text)
        }
    }

    /// Whether TTS audio is currently playing back.
    var isPlaying: Bool {
        synthesizer.isSpeaking
    }

    /// Stops any in-progress playback immediately.
    func stopPlayback() {
        synthesizer.stopSpeaking()
        // Resume the continuation so speakText doesn't hang
        speechFinishedContinuation?.resume()
        speechFinishedContinuation = nil
    }
}

// MARK: - NSSpeechSynthesizerDelegate

extension MacOSTTSClient: NSSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(_ sender: NSSpeechSynthesizer, didFinishSpeaking finishedSpeaking: Bool) {
        Task { @MainActor in
            self.speechFinishedContinuation?.resume()
            self.speechFinishedContinuation = nil
        }
    }
}
