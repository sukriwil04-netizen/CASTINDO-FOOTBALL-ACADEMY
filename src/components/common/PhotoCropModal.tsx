import React from 'react';
import { Crop, X } from 'lucide-react';
import { CompressedImageResult, DEFAULT_MAX_DATA_URL_LENGTH } from '../../utils/imageUtils.ts';
import { InteractivePhotoCropper } from './InteractivePhotoCropper.tsx';

interface PhotoCropModalProps {
  isOpen: boolean;
  sourceUrl: string | null;
  title?: string;
  aspectRatio?: number;
  maxWidth?: number;
  maxHeight?: number;
  maxDataUrlLength?: number;
  originalSize?: number;
  onApply: (result: CompressedImageResult) => void;
  onClose: () => void;
}

export const PhotoCropModal: React.FC<PhotoCropModalProps> = ({
  isOpen,
  sourceUrl,
  title = 'Crop & Atur Posisi Foto',
  aspectRatio = 1,
  maxWidth = 900,
  maxHeight = 900,
  maxDataUrlLength = DEFAULT_MAX_DATA_URL_LENGTH,
  originalSize,
  onApply,
  onClose,
}) => {
  if (!isOpen || !sourceUrl) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0F2744]/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-3xl border border-[#DCE4EE] shadow-2xl w-full max-w-xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-[#0F2744] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1D4E89] text-white flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-sm sm:text-base text-white truncate">
                {title}
              </h3>
              <p className="text-[11px] text-[#BCE0F0] truncate">
                Geser posisi wajah atau objek dan atur pembesaran sebelum menyimpan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Tutup cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-[#F5F7FA]">
          <InteractivePhotoCropper
            sourceUrl={sourceUrl}
            aspectRatio={aspectRatio}
            maxWidth={maxWidth}
            maxHeight={maxHeight}
            maxDataUrlLength={maxDataUrlLength}
            originalSize={originalSize}
            onApply={(res) => {
              onApply(res);
              onClose();
            }}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>
  );
};
