'use client'

import { useState } from 'react';
import { CallDialogProps } from '../../type/call_dialog';

export default function CallDialog({ isOpen, callId, onClose }: CallDialogProps) {
    const [copied, setCopied] = useState(false);

    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(callId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy: ', err);
            // Fallback for older browsers
            const textArea = document.createElement('textarea');
            textArea.value = callId;
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 bg-opacity-75 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
                <h2 className="text-xl font-bold mb-4 text-black">Room Created!</h2>
                <p className="mb-4 text-gray-600">
                    Share this Room ID with the person you want to call:
                </p>
                
                <div className="flex items-center space-x-2 mb-4">
                    <input
                        type="text"
                        value={callId}
                        readOnly
                        className="flex-1 p-2 border border-gray-300 rounded bg-gray-50 text-black font-mono text-sm"
                    />
                    <button
                        onClick={copyToClipboard}
                        className={`px-4 py-2 cursor-pointer rounded transition-colors font-medium ${
                            copied 
                                ? 'bg-green-500 text-white' 
                                : 'bg-blue-500 hover:bg-blue-600 text-white'
                        }`}
                    >
                        {copied ? '✓ Copied!' : 'Copy'}
                    </button>
                </div>
                
                <p className="text-sm text-gray-500 mb-4 text-center">
                    Waiting for the other person to join...
                </p>
                
                <div className="flex justify-end space-x-2">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded transition-colors font-medium cursor-pointer"
                    >
                        Cancel Call
                    </button>
                </div>
            </div>
        </div>
    );
}