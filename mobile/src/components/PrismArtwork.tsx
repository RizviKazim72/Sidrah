import React from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

// Original linework inspired by the geometry of a repeating eight-point rosette.
function Rosette({ x, y, scale, color }: { x: number; y: number; scale: number; color: string }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`} fill="none" stroke={color} strokeWidth={0.9}>
      <Circle r={49} />
      <Circle r={43} />
      {Array.from({ length: 8 }, (_, i) => (
        <G key={i} rotation={i * 45}>
          <Path d="M0 0 Q-20 -22 0 -43 Q20 -22 0 0Z" />
          <Path d="M0 -13 L-10 -30 L0 -49 L10 -30 Z" />
        </G>
      ))}
      <Circle r={8} />
    </G>
  );
}

export function HeroArtwork() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 240 210" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="arch" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#E6C990" stopOpacity="0.9" />
          <Stop offset="1" stopColor="#7B90CA" stopOpacity="0.35" />
        </LinearGradient>
        <LinearGradient id="glass" x1="0" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor="#76C5BD" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#6D65B6" stopOpacity="0.08" />
        </LinearGradient>
      </Defs>
      {Array.from({ length: 9 }, (_, i) => (
        <Path key={i} d={`M${i * 30 - 60} 210 l100 -210`} stroke="#AEC9DB" strokeOpacity={0.1} strokeWidth="1" />
      ))}
      <Path d="M35 220 V105 Q35 62 120 13 Q205 62 205 105 V220Z" fill="url(#glass)" stroke="url(#arch)" strokeWidth="1.5" />
      <Path d="M45 220 V107 Q45 70 120 26 Q195 70 195 107 V220 M55 220 V110 Q55 80 120 40 Q185 80 185 110 V220" fill="none" stroke="url(#arch)" strokeWidth="1.1" />
      <Path d="M65 210 V113 Q65 90 120 54 Q175 90 175 113 V210" fill="#101929" fillOpacity="0.4" stroke="#B6A6E7" strokeOpacity="0.7" />
      <Rosette x={120} y={120} scale={1.08} color="#E8D3A6" />
      <Rosette x={120} y={120} scale={0.62} color="#9EDAD1" />
      <Path d="M12 196 H228 M22 202 H218 M30 208 H210" stroke="#D6BE94" strokeOpacity="0.55" />
      {[[28, 67], [213, 53], [22, 136], [220, 128], [75, 26], [168, 22]].map(([x, y], i) => (
        <G key={i} stroke="#EAD4A5" strokeOpacity="0.8">
          <Path d={`M${x - 4} ${y} h8 M${x} ${y - 4} v8`} />
          <Circle cx={x} cy={y} r={1.5} fill="#EAD4A5" />
        </G>
      ))}
    </Svg>
  );
}

export function CardArtwork({ color }: { color: string }) {
  return (
    <Svg width={88} height={88} viewBox="0 0 100 100">
      <Rosette x={50} y={50} scale={0.92} color={color} />
      <Path d="M50 2 L98 50 L50 98 L2 50Z" fill="none" stroke={color} strokeWidth={0.7} />
    </Svg>
  );
}

export function StudioArtwork() {
  const heights = [14, 23, 38, 28, 48, 67, 43, 81, 57, 94, 65, 42, 73, 98, 54, 78, 45, 62, 32, 48, 26, 16];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 190 130" preserveAspectRatio="xMidYMid meet">
      <Defs>
        <LinearGradient id="wave" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E4D3FF" />
          <Stop offset="1" stopColor="#70C9BE" stopOpacity="0.65" />
        </LinearGradient>
      </Defs>
      {Array.from({ length: 5 }, (_, i) => (
        <Path key={i} d={`M0 ${21 + i * 22} H190`} stroke="#C2B5FF" strokeOpacity="0.15" />
      ))}
      {heights.map((height, i) => (
        <Path key={i} d={`M${11 + i * 8} ${65 - height / 2} V${65 + height / 2}`}
          stroke="url(#wave)" strokeWidth="3.5" strokeLinecap="round" />
      ))}
    </Svg>
  );
}
