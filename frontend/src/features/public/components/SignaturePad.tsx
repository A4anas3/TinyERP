import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const MAX_SIGNATURE_LENGTH = 700_000;

export interface SignaturePadProps {
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
  error?: string;
}

/**
 * Touch and mouse signature pad backed by HTML5 canvas.
 * Exports a compact PNG (falling back to JPEG if needed) strictly under 700,000 chars.
 */
export function SignaturePad({ onChange, disabled = false, error }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [sizeError, setSizeError] = useState<string | null>(null);

  const resetCanvasSurface = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width || 320));
    const height = 180;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  useEffect(() => {
    resetCanvasSurface();
  }, [resetCanvasSurface]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const emitSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInkRef.current) {
      setSizeError(null);
      onChange(null);
      return;
    }
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > MAX_SIGNATURE_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }
    if (dataUrl.length > MAX_SIGNATURE_LENGTH) {
      setSizeError('Signature image is too large. Please clear and sign more simply.');
      onChange(null);
      return;
    }
    setSizeError(null);
    onChange(dataUrl);
  }, [onChange]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(event.pointerId);
    const pt = getPoint(event);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(event);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    if (!hasInkRef.current) {
      hasInkRef.current = true;
      setHasInk(true);
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    emitSignature();
  };

  const handleClear = () => {
    hasInkRef.current = false;
    setHasInk(false);
    setSizeError(null);
    resetCanvasSurface();
    onChange(null);
  };

  const displayError = sizeError ?? error;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-black sm:text-sm">
          <PenLine className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          Sign inside the box <span className="text-rose-600">*</span>
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || !hasInk}
          onClick={handleClear}
        >
          <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </Button>
      </div>

      <div
        className={`relative overflow-hidden rounded-lg border-2 border-dashed bg-white ${
          displayError ? 'border-rose-500' : 'border-slate-300'
        }`}
      >
        <canvas
          ref={canvasRef}
          aria-label="Signature pad"
          role="img"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-[180px] w-full touch-none cursor-crosshair select-none"
        />
        {!hasInk && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
            Draw your signature with a finger or mouse
          </div>
        )}
      </div>

      {displayError ? (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {displayError}
        </p>
      ) : (
        <p className="text-[11px] text-slate-600">
          Accepted formats: PNG or JPEG signature image (max 700,000 characters).
        </p>
      )}
    </div>
  );
}
