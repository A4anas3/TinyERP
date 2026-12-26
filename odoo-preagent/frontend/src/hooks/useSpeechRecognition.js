import { useCallback, useEffect, useRef, useState } from "react";

/** Browser Web Speech API dictation hook matching VoiceDictationButton's contract. */
export function useSpeechRecognition() {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState(null);
  const recognitionRef = useRef(null);

  const SpeechRecognitionImpl =
    typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const isSupported = Boolean(SpeechRecognitionImpl);

  const stopRecording = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop calls when recognition is already inactive.
    }
    setIsListening(false);
    setInterimTranscript("");
  }, []);

  const startRecording = useCallback(() => {
    if (!SpeechRecognitionImpl) {
      setError("Voice dictation is not supported in this browser.");
      return;
    }
    try {
      setError(null);
      const recognition = new SpeechRecognitionImpl();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-IN";
      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalText += chunk;
          else interimText += chunk;
        }
        setTranscript(finalText.trim());
        setInterimTranscript(interimText.trim());
      };
      recognition.onerror = (event) => {
        setError(event?.error ? `Voice input error: ${event.error}` : "Voice input failed.");
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");
      };
      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      setError(err?.message || "Unable to start voice input.");
      setIsListening(false);
    }
  }, [SpeechRecognitionImpl]);

  const resetTranscript = useCallback(() => {
    setTranscript("");
    setInterimTranscript("");
    setError(null);
  }, []);

  useEffect(() => () => stopRecording(), [stopRecording]);

  return {
    isSupported,
    isListening,
    listening: isListening,
    transcript,
    interimTranscript,
    error,
    startRecording,
    stopRecording,
    start: startRecording,
    stop: stopRecording,
    startListening: startRecording,
    stopListening: stopRecording,
    resetTranscript,
  };
}

export default useSpeechRecognition;
