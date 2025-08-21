'use client'

import Image from 'next/image';
import { useState, useEffect } from 'react';

interface ImagePreviewDialogProps {
    isOpen: boolean;
    imageDocId: string | null;
    onClose: () => void;
    getImageDataUrl: (imageDocId: string) => Promise<string | null>;
}

const ImagePreviewDialog: React.FC<ImagePreviewDialogProps> = ({
    isOpen,
    imageDocId,
    onClose,
    getImageDataUrl
}) => {
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && imageDocId) {
            loadImage();
        } else {
            setImageUrl(null);
            setError(null);
        }
    }, [isOpen, imageDocId]);

    const loadImage = async () => {
        if (!imageDocId) return;

        setLoading(true);
        setError(null);

        try {
            const dataUrl = await getImageDataUrl(imageDocId);
            if (dataUrl) {
                setImageUrl(dataUrl);
            } else {
                setError('Could not load image data');
            }
        } catch (err) {
            setError('Error loading image: ' + err);
        } finally {
            setLoading(false);
        }
    };

    const handleBackdropClick = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    const downloadImage = () => {
        if (imageUrl && imageDocId) {
            const link = document.createElement('a');
            link.href = imageUrl;
            link.download = `image_${imageDocId}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 bg-black/50 bg-opacity-75 flex items-center justify-center z-50 p-4"
            onClick={handleBackdropClick}
        >
            <div className="bg-white rounded-lg max-w-4xl max-h-[90vh] w-full overflow-hidden">
                <div className="flex justify-between items-center p-4 border-b">
                    <h2 className="text-xl font-bold text-black">Image Preview</h2>
                    <div className="flex space-x-2">
                        {imageUrl && (
                            <button
                                onClick={downloadImage}
                                className="px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded text-sm flex items-center space-x-1"
                            >
                                <span>💾</span>
                                <span>Download</span>
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="px-3 py-1 bg-gray-500 hover:bg-gray-600 text-white rounded text-sm"
                        >
                            ✕ Close
                        </button>
                    </div>
                </div>

                <div className="p-4 max-h-[calc(90vh-80px)] overflow-auto">
                    {loading && (
                        <div className="flex items-center justify-center py-12">
                            <div className="text-center">
                                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                                <p className="text-gray-600">Loading image...</p>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="flex items-center justify-center py-12">
                            <div className="text-center">
                                <div className="text-6xl mb-4">❌</div>
                                <p className="text-red-600 font-medium">Error Loading Image</p>
                                <p className="text-gray-600 text-sm mt-2">{error}</p>
                                <button
                                    onClick={loadImage}
                                    className="mt-4 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded"
                                >
                                    Retry
                                </button>
                            </div>
                        </div>
                    )}

                    {imageUrl && !loading && !error && (
                        <div className="text-center">
                            <Image src={imageUrl} alt="Captured screenshot" className="max-w-full max-h-full object-contain rounded-lg shadow-lg mx-auto" style={{ maxHeight: 'calc(90vh - 160px)' }} width={600} height={500}  />
                            <div className="mt-4 text-sm text-gray-600">
                                <p>Image ID: {imageDocId}</p>
                                <p>Click outside the dialog to close</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ImagePreviewDialog;