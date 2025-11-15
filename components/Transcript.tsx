
import React, { useRef, useEffect } from 'react';
import { TranscriptTurn } from '../types';
import { CogIcon } from './icons';

interface TranscriptProps {
  turns: TranscriptTurn[];
}

const Transcript: React.FC<TranscriptProps> = ({ turns }) => {
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [turns]);

    return (
        <div ref={scrollRef} className="flex-1 p-6 space-y-6 overflow-y-auto bg-gray-800 rounded-lg shadow-inner">
            {turns.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                    <CogIcon className="w-16 h-16 mb-4 animate-spin-slow" />
                    <p className="text-xl">Press the start button to begin.</p>
                    <p>Example: "The primary conveyor belt is making a loud squeaking noise."</p>
                </div>
            ) : (
                turns.map((turn) => (
                    <div key={turn.id} className={`flex ${turn.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-xl px-5 py-3 rounded-2xl shadow-md ${turn.speaker === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-gray-700 text-gray-200 rounded-bl-none'}`}>
                            <p className="font-bold capitalize mb-1 text-sm">{turn.speaker}</p>
                            <p>{turn.text}</p>
                        </div>
                    </div>
                ))
            )}
        </div>
    );
};

export default Transcript;
