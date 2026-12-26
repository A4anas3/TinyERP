import React, { useState, useRef, useEffect } from "react";
import { Camera, X, RefreshCw, Check, AlertCircle } from "lucide-react";

export function CameraCaptureModal({ isOpen, ...props }) {
  return isOpen ? <CameraPreview {...props} /> : null;
}

function CameraPreview({ onClose, onPhotoCaptured, initialFacingMode = "user" }) {
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [facingMode, setFacingMode] = useState(initialFacingMode);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    // Release the camera during review. Retake mounts a fresh video element.
    if (capturedPhoto) return;
    let activeStream = null;
    let isCancelled = false;

    async function startCamera() {
      try {
        if (!window.isSecureContext) {
          setError("Open this page over HTTPS or on localhost to use the camera.");
          return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          setError("Your browser does not support in-browser camera access.");
          return;
        }

        const mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });

        if (isCancelled) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        activeStream = mediaStream;
        const [track] = mediaStream.getVideoTracks();
        const cameraStopped = () => {
          if (isCancelled) return;
          setReady(false);
          setError("The camera stopped. Close this window and try again, or choose a saved photo.");
        };
        if (!track || track.readyState === "ended") {
          cameraStopped();
          return;
        }
        track.addEventListener("ended", cameraStopped, { once: true });
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play();
        }
      } catch (err) {
        if (isCancelled) return;
        activeStream?.getTracks().forEach((track) => track.stop());
        setError(
          err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
            ? "Camera permission denied. Please allow camera access in your browser."
            : "No webcam found or camera is currently in use by another application."
        );
      }
    }

    startCamera();

    return () => {
      isCancelled = true;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [capturedPhoto, facingMode]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!ready || !video?.videoWidth || !video.videoHeight || !video.srcObject?.active) return;
    setReady(false);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Could not capture a photo. Close the camera and try again.");
          return;
        }
        const file = new File([blob], `camera-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
        setCapturedPhoto({ file, dataUrl });
      },
      "image/jpeg",
      0.9
    );
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
  };

  const handleConfirm = () => {
    if (capturedPhoto?.file) {
      onPhotoCaptured(capturedPhoto.file);
      onClose();
    }
  };

  const toggleFacingMode = () => {
    setReady(false);
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Camera"
      onCancel={onClose}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-sky-border bg-card p-4 shadow-2xl backdrop:bg-background/80 backdrop:backdrop-blur-sm"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between pb-3 border-b border-sky-border/40 select-none">
        <div className="flex items-center gap-2 text-cyan-500 dark:text-cyan-400 font-semibold text-sm">
          <Camera className="w-4 h-4" />
          <span>Camera</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-900 dark:text-cyan-300 hover:bg-muted/70 transition-colors cursor-pointer"
          title="Close camera"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Viewfinder Area */}
      <div className="relative mt-3 w-full aspect-[4/3] max-h-[60dvh] rounded-lg overflow-hidden bg-muted/40 flex items-center justify-center border border-sky-border/40 shadow-inner">
        {error ? (
          <div className="p-4 text-center text-xs text-rose-400 flex flex-col items-center gap-2">
            <AlertCircle className="w-6 h-6 text-rose-400" />
            <span>{error}</span>
          </div>
        ) : capturedPhoto ? (
          <img
            src={capturedPhoto.dataUrl}
            alt="Captured"
            className="w-full h-full object-contain"
          />
        ) : (
          <video
            key={facingMode}
            ref={videoRef}
            onPlaying={() => setReady(true)}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain"
          />
        )}

        {!ready && !error && !capturedPhoto && (
          <span role="status" className="absolute text-sm text-slate-900 dark:text-cyan-300">
            Opening camera…
          </span>
        )}
        {!error && !capturedPhoto && (
          <button
            type="button"
            disabled={!ready}
            onClick={toggleFacingMode}
            title="Switch Camera (Front / Back)"
            className="absolute top-2.5 right-2.5 p-2 rounded-full bg-card text-primary hover:bg-muted backdrop-blur-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-2 pt-3 select-none">
        {capturedPhoto ? (
          <>
            <button
              type="button"
              onClick={handleRetake}
              className="px-3.5 py-1.5 rounded-xl border border-sky-border/60 text-xs font-medium text-slate-900 dark:text-cyan-300 hover:bg-muted/70 transition-colors cursor-pointer"
            >
              Retake
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer shadow-sm active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Attach Photo</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-sky-border/60 text-xs font-medium text-slate-900 dark:text-cyan-300 hover:bg-muted/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCapture}
              disabled={!ready || Boolean(error)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer shadow-sm disabled:opacity-40 disabled:pointer-events-none active:scale-95"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Capture Photo</span>
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}

export default CameraCaptureModal;
