
export enum AppStatus {
  IDLE = 'Idle',
  CONNECTING = 'Connecting...',
  LISTENING = 'Listening...',
  SPEAKING = 'Speaking...',
  ERROR = 'Error',
}

export interface TranscriptTurn {
  id: number;
  speaker: 'user' | 'model';
  text: string;
}

export interface Schematic {
  partName: string;
  imageUrl: string;
}
