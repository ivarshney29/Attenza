import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X, Upload, ShieldCheck, AlertTriangle } from 'lucide-react';
import jsQR from 'jsqr';

interface WebcamCaptureProps {
  onCapture: (base64Image: string) => void;
  onCancel: () => void;
  facingMode?: 'user' | 'environment';
  label?: string;
}

export const WebcamCapture: React.FC<WebcamCaptureProps> = ({
  onCapture,
  onCancel,
  facingMode = 'user',
  label = 'Camera Viewfinder'
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentFacingMode, setCurrentFacingMode] = useState<'user' | 'environment'>(facingMode);
  const [isLoading, setIsLoading] = useState(true);
  const [scanningMessage, setScanningMessage] = useState<string>('Align dynamic QR inside the frame');

  useEffect(() => {
    let activeStream: MediaStream | null = null;
    setIsLoading(true);
    setError(null);

    const startCamera = async () => {
      try {
        const constraints = {
          video: {
            facingMode: currentFacingMode,
            width: { ideal: 640 },
            height: { ideal: 480 }
          },
          audio: false
        };
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        activeStream = mediaStream;
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
        setIsLoading(false);
      } catch (err: any) {
        console.error('Webcam Access Error:', err);
        setError(
          'Could not start camera stream. Please ensure camera permissions are allowed and no other app is using it.'
        );
        setIsLoading(false);
      }
    };

    startCamera();

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [currentFacingMode]);

  // Active Real-time Video frame processing for QR Code decoding with jsQR
  useEffect(() => {
    if (!stream) return;

    let animId: number;
    let isDecodingActive = true;

    // Off-screen canvas for decoding
    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d');

    const scanFrame = () => {
      if (!isDecodingActive) return;

      const video = videoRef.current;
      if (video && video.readyState === video.HAVE_ENOUGH_DATA && scanCtx) {
        const width = video.videoWidth;
        const height = video.videoHeight;
        scanCanvas.width = width;
        scanCanvas.height = height;

        // Draw current viewport frame
        scanCtx.drawImage(video, 0, 0, width, height);

        // Extract raw pixel data
        const imgData = scanCtx.getImageData(0, 0, width, height);

        // Run jsQR
        const decoded = jsQR(imgData.data, width, height, {
          inversionAttempts: 'dontInvert'
        });

        if (decoded && decoded.data) {
          console.log('[Scanner] QR Code decoded successfully from live feed:', decoded.data);
          onCapture(`DATA:QR_CODE:${decoded.data}`);
          isDecodingActive = false;
          return;
        }
      }

      animId = requestAnimationFrame(scanFrame);
    };

    // Delay scanning slightly for video setup
    const initialDelay = setTimeout(() => {
      scanFrame();
    }, 400);

    return () => {
      isDecodingActive = false;
      cancelAnimationFrame(animId);
      clearTimeout(initialDelay);
    };
  }, [stream, onCapture]);

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      if (context) {
        const videoWidth = video.videoWidth || 640;
        const videoHeight = video.videoHeight || 480;
        canvas.width = videoWidth;
        canvas.height = videoHeight;
        
        if (currentFacingMode === 'user') {
          context.translate(videoWidth, 0);
          context.scale(-1, 1);
        }
        
        context.drawImage(video, 0, 0, videoWidth, videoHeight);
        
        if (currentFacingMode === 'user') {
          context.setTransform(1, 0, 0, 1, 0, 0);
        }
        
        const base64Image = canvas.toDataURL('image/jpeg', 0.85);

        // When capturing static frame manually, check if there is a QR in it too
        try {
          const imgData = context.getImageData(0, 0, videoWidth, videoHeight);
          const decoded = jsQR(imgData.data, videoWidth, videoHeight);
          if (decoded && decoded.data) {
            onCapture(`DATA:QR_CODE:${decoded.data}`);
          } else {
            onCapture(base64Image);
          }
        } catch (e) {
          onCapture(base64Image);
        }
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
          try {
            const imgData = ctx.getImageData(0, 0, img.width, img.height);
            const decoded = jsQR(imgData.data, img.width, img.height);
            if (decoded && decoded.data) {
              onCapture(`DATA:QR_CODE:${decoded.data}`);
            } else {
              // Trigger invalid upload
              onCapture(`DATA:INVALID_IMAGE_OR_SELFIE`);
            }
          } catch (err) {
            onCapture(`DATA:INVALID_IMAGE_OR_SELFIE`);
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const toggleFacingMode = () => {
    setCurrentFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  return (
    <div className="bg-slate-950 rounded-lg p-3 text-center border border-slate-800 text-slate-100 flex flex-col justify-between relative min-h-[220px] overflow-hidden">
      <div className="absolute top-1.5 left-2 text-[8px] font-mono tracking-widest text-[#1e3a8a] bg-blue-100/90 text-blue-900 px-1 py-0.5 rounded font-bold uppercase z-10">
        {label}
      </div>
      <button
        onClick={onCancel}
        type="button"
        className="absolute top-1.5 right-1.5 p-1 bg-slate-900/80 hover:bg-slate-800 rounded-full border border-slate-800 text-slate-400 hover:text-white z-10 transition-colors cursor-pointer"
      >
        <X size={12} />
      </button>

      {error ? (
        <div className="my-auto p-4 text-xs text-slate-350 bg-slate-900 rounded border border-slate-800 leading-normal space-y-3">
          <p className="font-bold text-[11px] text-amber-500 flex items-center justify-center gap-1.5">
            <AlertTriangle size={14} />
            Camera Stream Unavailable (Testing Environment)
          </p>
          <p className="text-[10.5px] text-slate-400 leading-normal">
            No active webcam detected. You can upload a screenshot of the dynamic QR code or use the simulated triggers below:
          </p>
          
          <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 bg-[#1e3a8a] hover:bg-blue-800 text-white font-bold rounded text-[10px] uppercase tracking-wide flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Upload size={13} />
              Upload QR Screenshot File
            </button>
            <input 
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                const mockPhotos = [
                  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=320&auto=format&fit=crop&q=60', // user photo
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=320&auto=format&fit=crop&q=60',
                  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=320&auto=format&fit=crop&q=60',
                  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=320&auto=format&fit=crop&q=60'
                ];
                const randomPhoto = mockPhotos[Math.floor(Math.random() * mockPhotos.length)];
                onCapture(randomPhoto);
              }}
              className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded text-[10.5px] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera size={11} />
              Simulate Portrait/Selfie Image
            </button>
          </div>
        </div>
      ) : (
        <div className="relative flex flex-col items-center justify-center bg-slate-900 h-44 rounded overflow-hidden mt-5 mb-2 border border-slate-800 group">
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10 bg-slate-950/85">
              <div className="w-5 h-5 border-2 border-[#1e3a8a] border-t-transparent rounded-full animate-spin mb-1.5"></div>
              <span className="text-[9px] text-slate-400 font-mono tracking-wide animate-pulse">CONNECTING VIEWPORT...</span>
            </div>
          )}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${currentFacingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          
          {/* Real-time scanning visual overlay bounds box */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-28 h-28 border-2 border-dashed border-sky-400 rounded-lg relative animate-pulse flex items-center justify-center">
              <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-sky-400"></div>
              <div className="absolute -top-1 -right-1 w-3 h-3 border-t-2 border-r-2 border-sky-400"></div>
              <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b-2 border-l-2 border-sky-400"></div>
              <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-sky-400"></div>
              <span className="text-[8px] font-mono text-sky-300 bg-sky-950/80 px-1 rounded absolute bottom-2 leading-none uppercase select-none font-bold">QR Target Area</span>
            </div>
          </div>

          <div className="absolute bottom-1 right-2 text-[7px] font-mono text-emerald-400 animate-pulse bg-slate-950/70 px-1.5 py-0.5 rounded flex items-center gap-1 border border-emerald-500/20">
            <span className="w-1 h-1 rounded-full bg-emerald-400 animate-ping"></span>
            <span>FEED OPEN - {currentFacingMode === 'user' ? 'FRONT' : 'REAR'}</span>
          </div>

          {/* Quick instructions banner inside video pane */}
          <div className="absolute top-1 right-2 pointer-events-none text-[8px] font-sans text-sky-400 bg-sky-950/85 border border-sky-850 px-2 py-0.5 rounded-full shadow-md font-medium">
            Active Auto-Decoder On
          </div>
        </div>
      )}

      {!error && !isLoading && (
        <div className="space-y-2 mt-1">
          <div className="flex gap-2 w-full">
            <button
              type="button"
              onClick={toggleFacingMode}
              className="flex-shrink-0 p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-white rounded transition hover:bg-slate-800 cursor-pointer active:scale-95"
              title="Switch front/rear camera"
            >
              <RefreshCw size={12} />
            </button>
            <button
              type="button"
              onClick={handleCapture}
              className="flex-grow py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-[10px] font-bold font-sans transition hover:shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 uppercase"
            >
              <Camera size={11} />
              Manual Snapshot Check
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 bg-[#1e3a8a] hover:bg-blue-800 text-white rounded text-[10px] font-bold transition cursor-pointer flex items-center gap-1 uppercase"
              title="Upload QR Screenshot file from memory"
            >
              <Upload size={11} />
              Upload QR
            </button>
          </div>
          
          <input 
            type="file"
            ref={fileInputRef}
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
