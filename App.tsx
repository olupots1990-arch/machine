
import React, { useState, useRef, useCallback } from 'react';
// FIX: Removed non-exported type `LiveSession`.
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration } from '@google/genai';
import { AppStatus, TranscriptTurn, Schematic } from './types';
import { decodeAudioData, createBlob } from './utils/audio';
import { decode } from './utils/audio';
import Transcript from './components/Transcript';
import SchematicViewer from './components/SchematicViewer';
import StatusIndicator from './components/StatusIndicator';
import { MicrophoneIcon, StopIcon } from './components/icons';

const App: React.FC = () => {
    const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
    const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
    const [schematic, setSchematic] = useState<Schematic | null>(null);

    // FIX: Changed type to `any` because `LiveSession` is not an exported type.
    const sessionRef = useRef<any>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
    
    const nextStartTimeRef = useRef<number>(0);
    const audioSources = useRef<Set<AudioBufferSourceNode>>(new Set());

    const currentInputTranscription = useRef('');
    const currentOutputTranscription = useRef('');
    
    const stopAudioPlayback = useCallback(() => {
        audioSources.current.forEach(source => {
            source.stop();
        });
        audioSources.current.clear();
        nextStartTimeRef.current = 0;
    }, []);
    
    const getMachineSchematicFunction: FunctionDeclaration = {
        name: 'getMachineSchematic',
        parameters: {
            type: Type.OBJECT,
            description: 'Get the schematic or diagram for a specific machine part.',
            properties: {
                partName: {
                    type: Type.STRING,
                    description: 'The name of the machine part, e.g., "gearbox", "actuator", "main bearing".'
                }
            },
            required: ['partName'],
        }
    };

    const startSession = useCallback(async () => {
        setStatus(AppStatus.CONNECTING);
        setTranscript([]);
        setSchematic(null);
        
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            
            if (!outputAudioContextRef.current) {
                outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            }
            if (!inputAudioContextRef.current) {
                inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            }

            const sessionPromise = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                config: {
                    responseModalities: [Modality.AUDIO],
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                    tools: [{ functionDeclarations: [getMachineSchematicFunction] }],
                    systemInstruction: 'You are an expert machine repair AI assistant named "Cogsworth". Your goal is to guide users through troubleshooting and repairing complex machinery. Be clear, concise, and ask clarifying questions. When the user needs a visual aid for a specific part, use the getMachineSchematic tool to request a diagram.',
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
                    },
                },
                callbacks: {
                    onopen: async () => {
                        setStatus(AppStatus.LISTENING);
                        mediaStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
                        sourceRef.current = inputAudioContextRef.current!.createMediaStreamSource(mediaStreamRef.current);
                        scriptProcessorRef.current = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
                        
                        scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob = createBlob(inputData);
                            sessionRef.current?.then((session) => {
                                session.sendRealtimeInput({ media: pcmBlob });
                            });
                        };
                        sourceRef.current.connect(scriptProcessorRef.current);
                        scriptProcessorRef.current.connect(inputAudioContextRef.current!.destination);
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        // Handle audio output
                        const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData.data;
                        if (audioData) {
                            setStatus(AppStatus.SPEAKING);
                            const decoded = decode(audioData);
                            const audioBuffer = await decodeAudioData(decoded, outputAudioContextRef.current!, 24000, 1);
                            const source = outputAudioContextRef.current!.createBufferSource();
                            source.buffer = audioBuffer;
                            source.connect(outputAudioContextRef.current!.destination);
                            
                            const currentTime = outputAudioContextRef.current!.currentTime;
                            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, currentTime);

                            source.start(nextStartTimeRef.current);
                            nextStartTimeRef.current += audioBuffer.duration;
                            audioSources.current.add(source);
                            source.onended = () => {
                                audioSources.current.delete(source);
                                if (audioSources.current.size === 0) {
                                    setStatus(AppStatus.LISTENING);
                                }
                            };
                        }
                        
                        // Handle interruption
                        if (message.serverContent?.interrupted) {
                            stopAudioPlayback();
                        }

                        // Handle transcription
                        if (message.serverContent?.inputTranscription) {
                            currentInputTranscription.current += message.serverContent.inputTranscription.text;
                        }
                        if (message.serverContent?.outputTranscription) {
                            currentOutputTranscription.current += message.serverContent.outputTranscription.text;
                        }

                        if (message.serverContent?.turnComplete) {
                            const userTurn = currentInputTranscription.current.trim();
                            const modelTurn = currentOutputTranscription.current.trim();

                            setTranscript(prev => {
                                let newTurns: TranscriptTurn[] = [...prev];
                                if (userTurn) newTurns.push({ id: Date.now(), speaker: 'user', text: userTurn });
                                if (modelTurn) newTurns.push({ id: Date.now() + 1, speaker: 'model', text: modelTurn });
                                return newTurns;
                            });

                            currentInputTranscription.current = '';
                            currentOutputTranscription.current = '';
                        }
                        
                        // Handle function calls
                        if (message.toolCall?.functionCalls) {
                            for (const fc of message.toolCall.functionCalls) {
                                if (fc.name === 'getMachineSchematic') {
                                    // FIX: Cast `partName` to string as `fc.args` values are `unknown`.
                                    const partName = fc.args.partName as string;
                                    setSchematic({
                                        partName,
                                        imageUrl: `https://picsum.photos/seed/${partName.replace(/\s/g, '')}/500/400`
                                    });
                                    sessionRef.current?.then(session => {
                                        session.sendToolResponse({
                                            functionResponses: {
                                                id: fc.id,
                                                name: fc.name,
                                                response: { result: `Schematic for ${partName} is now displayed.` }
                                            }
                                        });
                                    });
                                }
                            }
                        }
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('API Error:', e);
                        setStatus(AppStatus.ERROR);
                        stopSession();
                    },
                    onclose: (e: CloseEvent) => {
                        stopSession(false);
                    },
                }
            });
            sessionRef.current = sessionPromise;

        } catch (error) {
            console.error('Failed to start session:', error);
            setStatus(AppStatus.ERROR);
        }
    }, [getMachineSchematicFunction, stopAudioPlayback]);

    const stopSession = useCallback(async (shouldClose = true) => {
        setStatus(AppStatus.IDLE);
        
        if (sessionRef.current && shouldClose) {
            try {
                const session = await sessionRef.current;
                session.close();
            } catch (e) {
                console.error("Error closing session", e);
            }
        }
        sessionRef.current = null;
        
        scriptProcessorRef.current?.disconnect();
        sourceRef.current?.disconnect();
        mediaStreamRef.current?.getTracks().forEach(track => track.stop());
        
        scriptProcessorRef.current = null;
        sourceRef.current = null;
        mediaStreamRef.current = null;
        
        stopAudioPlayback();

        currentInputTranscription.current = '';
        currentOutputTranscription.current = '';

    }, [stopAudioPlayback]);
    
    const handleToggleSession = () => {
        if (status === AppStatus.IDLE || status === AppStatus.ERROR) {
            startSession();
        } else {
            stopSession();
        }
    };

    return (
        <div className="flex flex-col h-screen bg-gray-900 text-gray-100 font-sans">
            <header className="p-4 border-b border-gray-700 shadow-md">
                <h1 className="text-3xl font-bold text-center text-blue-400">Machine Repair AI Assistant</h1>
            </header>

            <main className="flex-1 flex flex-col md:flex-row p-4 gap-4 overflow-hidden">
                <div className="flex-1 flex flex-col">
                    <Transcript turns={transcript} />
                </div>
                <SchematicViewer schematic={schematic} />
            </main>

            <footer className="p-4 bg-gray-800/50 backdrop-blur-sm border-t border-gray-700 flex items-center justify-center sticky bottom-0">
                <div className="flex items-center gap-8">
                    <button
                        onClick={handleToggleSession}
                        className={`p-4 rounded-full transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 ${
                            status === AppStatus.IDLE || status === AppStatus.ERROR ? 'bg-green-600 hover:bg-green-700 focus:ring-green-500' : 'bg-red-600 hover:bg-red-700 focus:ring-red-500'
                        }`}
                        aria-label={status === AppStatus.IDLE ? 'Start Session' : 'Stop Session'}
                    >
                        {status === AppStatus.IDLE || status === AppStatus.ERROR ? (
                            <MicrophoneIcon className="w-8 h-8 text-white" />
                        ) : (
                            <StopIcon className="w-8 h-8 text-white" />
                        )}
                    </button>
                    <StatusIndicator status={status} />
                </div>
            </footer>
        </div>
    );
};

export default App;
