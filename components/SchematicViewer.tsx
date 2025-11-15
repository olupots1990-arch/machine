
import React from 'react';
import { Schematic } from '../types';

interface SchematicViewerProps {
  schematic: Schematic | null;
}

const SchematicViewer: React.FC<SchematicViewerProps> = ({ schematic }) => {
  return (
    <div className="w-full md:w-1/3 bg-gray-800 rounded-lg p-6 flex flex-col items-center justify-center shadow-lg">
      <h2 className="text-2xl font-bold mb-4 text-gray-200 border-b-2 border-blue-500 pb-2 w-full text-center">Schematic Viewer</h2>
      {schematic ? (
        <div className="w-full text-center">
          <p className="text-xl font-semibold mb-4 text-blue-400">{schematic.partName}</p>
          <div className="bg-gray-700 p-2 rounded-lg shadow-inner">
            <img 
              src={schematic.imageUrl} 
              alt={`Schematic for ${schematic.partName}`} 
              className="w-full h-auto object-contain rounded-md" 
            />
          </div>
        </div>
      ) : (
        <div className="text-center text-gray-400">
          <p>Schematics requested during the conversation will appear here.</p>
        </div>
      )}
    </div>
  );
};

export default SchematicViewer;
