import React, { useEffect, useState } from 'react';
import { useFlow } from '@/contexts/FlowContext';

export const AriaAnnouncer = () => {
  const { state } = useFlow();
  const [msg, setMsg] = useState('');
  useEffect(() => {
    setMsg(state.ariaMessage);
  }, [state.ariaMessage]);
  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">{msg}</div>
  );
};
