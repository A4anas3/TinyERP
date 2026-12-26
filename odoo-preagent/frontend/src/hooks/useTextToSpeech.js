import { useState, useRef, useCallback, useEffect } from "react";

const useTextToSpeech = () => {
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [isSupported, setIsSupported] = useState(
        typeof window !== "undefined" && ("speechSynthesis" in window || "webkitSpeechSynthesis" in window)
    );
    const [progress, setProgress] = useState(0);
    const utteranceRef = useRef(null);
    const voicesRef = useRef([]);

    // Populate voices when loaded by the browser
    useEffect(() => {
        if (typeof window === "undefined" || !window.speechSynthesis) return;

        const updateVoices = () => {
            voicesRef.current = window.speechSynthesis.getVoices();
        };

        updateVoices();
        if (window.speechSynthesis.onvoiceschanged !== undefined) {
            window.speechSynthesis.onvoiceschanged = updateVoices;
        }

        return () => {
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    const speak = useCallback((text) => {
        if (!text || typeof window === "undefined" || !window.speechSynthesis) return;

        // Stop any active speech before starting a new one
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utteranceRef.current = utterance;

        // Prefer natural Indian English voice if available, else standard English
        const availableVoices = voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices();
        const preferredVoice =
            availableVoices.find((v) => v.lang === "en-IN") ||
            availableVoices.find((v) => v.lang === "en_IN") ||
            availableVoices.find((v) => v.lang.startsWith("en")) ||
            availableVoices[0];

        if (preferredVoice) {
            utterance.voice = preferredVoice;
        }

        utterance.rate = 1.0; // Clear, measured pace
        utterance.pitch = 1.0;

        utterance.onstart = () => {
            setIsSpeaking(true);
            setIsPaused(false);
            setProgress(0);
        };

        utterance.onpause = () => {
            setIsPaused(true);
        };

        utterance.onresume = () => {
            setIsPaused(false);
        };

        utterance.onend = () => {
            setIsSpeaking(false);
            setIsPaused(false);
            setProgress(100);
        };

        utterance.onerror = (e) => {
            // "interrupted" or "canceled" occur normally when user stops or re-clicks
            if (e.error !== "interrupted" && e.error !== "canceled") {
                console.error("SpeechSynthesis error:", e);
            }
            setIsSpeaking(false);
            setIsPaused(false);
        };

        // Track live narrative reading progress by character index
        utterance.onboundary = (e) => {
            if (text.length > 0 && e.charIndex) {
                setProgress(Math.min(100, Math.round((e.charIndex / text.length) * 100)));
            }
        };

        window.speechSynthesis.speak(utterance);
    }, []);

    const pause = useCallback(() => {
        if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
            window.speechSynthesis.pause();
            setIsPaused(true);
        }
    }, []);

    const resume = useCallback(() => {
        if (typeof window !== "undefined" && window.speechSynthesis?.paused) {
            window.speechSynthesis.resume();
            setIsPaused(false);
        }
    }, []);

    const stop = useCallback(() => {
        if (typeof window !== "undefined" && window.speechSynthesis) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
            setIsPaused(false);
            setProgress(0);
        }
    }, []);

    return {
        speak,
        pause,
        resume,
        stop,
        isSpeaking,
        isPaused,
        isSupported,
        progress,
    };
};

export default useTextToSpeech;
