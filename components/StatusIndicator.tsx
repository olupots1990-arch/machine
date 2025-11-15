
import React from 'react';
import { AppStatus } from '../types';

interface StatusIndicatorProps {
  status: AppStatus;
}

const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status }) => {
  const getStatusColor = () => {
    switch (status) {
      case AppStatus.LISTENING:
        return 'bg-green-500';
      case AppStatus.SPEAKING:
        return 'bg-blue-500';
      case AppStatus.CONNECTING:
        return 'bg-yellow-500';
      case AppStatus.ERROR:
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <div className="flex items-center space-x-3">
      <div className={`w-4 h-4 rounded-full ${getStatusColor()} animate-pulse`}></div>
      <span className="text-lg font-medium text-gray-300">{status}</span>
    </div>
  );
};

export default StatusIndicator;
