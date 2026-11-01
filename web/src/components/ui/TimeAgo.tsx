"use client";

import { useState, useEffect } from "react";
import { formatSecondsAgo } from "@/lib/utils";

interface TimeAgoProps {
  timestamp: string;
  className?: string;
}

export function TimeAgo({ timestamp, className }: TimeAgoProps) {
  const [label, setLabel] = useState("…");

  useEffect(() => {
    function update() {
      const seconds = Math.floor(
        (Date.now() - new Date(timestamp).getTime()) / 1000
      );
      setLabel(formatSecondsAgo(seconds));
    }
    update();
    const id = setInterval(update, 10_000);
    return () => clearInterval(id);
  }, [timestamp]);

  return <span className={className}>{label}</span>;
}
