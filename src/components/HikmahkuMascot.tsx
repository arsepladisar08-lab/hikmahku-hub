import React, { useMemo } from 'react';

export type MascotCharacter = 'boy' | 'girl';
export type MascotMood = 'happy' | 'thinking' | 'excited';

function buildHikmahkuMascotSVG(character: MascotCharacter, mood: MascotMood): string {
      const uid = 'hk_' + Math.random().toString(36).slice(2, 8);
      const isGirl = character === 'girl';
      const bgPalette = { happy: '#F9CE59', thinking: '#A7B77B', excited: '#75A59C' };
      const bgCircleColor = bgPalette[mood] || bgPalette.happy;
      const goldenRays = `<g class="hk-rays"><path class="hk-ray hk-ray-1" d="M148 28 L153 12" stroke="#F7B924" stroke-width="7.5" stroke-linecap="round"/><path class="hk-ray hk-ray-2" d="M161 38 L175 26" stroke="#F7B924" stroke-width="7.5" stroke-linecap="round"/><path class="hk-ray hk-ray-3" d="M167 53 L184 49" stroke="#F7B924" stroke-width="7.5" stroke-linecap="round"/></g>`;
      const leftSparks = `<g class="hk-left-sparks"><path class="hk-ray hk-ray-2" d="M22 126 L12 122" stroke="#F8E18C" stroke-width="5.5" stroke-linecap="round"/><path class="hk-ray hk-ray-3" d="M25 140 L14 144" stroke="#F8E18C" stroke-width="5.5" stroke-linecap="round"/></g>`;
      const thoughtBubble = `<g class="hk-thought-bubble"><path d="M143 56 C133 50 128 38 133 26 C138 14 156 10 171 15 C185 20 192 34 186 47 C181 58 166 63 153 60 L138 69 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><circle class="hk-dot hk-dot-1" cx="147" cy="36" r="4.2" fill="#26231F"/><circle class="hk-dot hk-dot-2" cx="160" cy="36" r="4.2" fill="#26231F"/><circle class="hk-dot hk-dot-3" cx="173" cy="36" r="4.2" fill="#26231F"/></g>`;
      function renderFaceFeatures(offsetY: number, headTilt: number): string {
        const cheeks = `<ellipse cx="67" cy="${118 + offsetY}" rx="11" ry="6.5" fill="#F59E9E" opacity="0.62"/><ellipse cx="122" cy="${115 + offsetY}" rx="10.5" ry="6.2" fill="#F59E9E" opacity="0.62"/>`;
        if (mood === 'thinking') {
          return `<g transform="rotate(${headTilt} 95 110)">${cheeks}<path d="M71 ${91 + offsetY} Q78 ${86 + offsetY} 85 ${90 + offsetY}" fill="none" stroke="#26231F" stroke-width="3.6" stroke-linecap="round"/><path d="M107 ${87 + offsetY} Q114 ${82 + offsetY} 121 ${87 + offsetY}" fill="none" stroke="#26231F" stroke-width="3.6" stroke-linecap="round"/><g class="hk-eyes-blink"><g class="hk-pupils"><ellipse cx="80" cy="${104 + offsetY}" rx="4.8" ry="6.2" fill="#26231F"/><circle cx="81.6" cy="${101.8 + offsetY}" r="1.6" fill="#FFFFFF"/><ellipse cx="114" cy="${101 + offsetY}" rx="4.8" ry="6.2" fill="#26231F"/><circle cx="115.6" cy="${98.8 + offsetY}" r="1.6" fill="#FFFFFF"/></g></g><path d="M97 ${107 + offsetY} Q100 ${110 + offsetY} 96 ${113 + offsetY}" fill="none" stroke="#C98D6C" stroke-width="2.6" stroke-linecap="round"/><path d="M92 ${123 + offsetY} Q98 ${119 + offsetY} 104 ${122 + offsetY}" fill="none" stroke="#B6604E" stroke-width="3.2" stroke-linecap="round"/></g>`;
        }
        const teethMarkup = isGirl ? `<path d="M81 ${117 + offsetY} Q96 ${121 + offsetY} 111 ${116 + offsetY} L109 ${122 + offsetY} Q96 ${125 + offsetY} 83 ${122 + offsetY} Z" fill="#FFFFFF"/>` : '';
        return `<g>${cheeks}<path d="M70 ${91 + offsetY} Q78 ${86 + offsetY} 86 ${90 + offsetY}" fill="none" stroke="#26231F" stroke-width="3.6" stroke-linecap="round"/><path d="M106 ${88 + offsetY} Q114 ${84 + offsetY} 122 ${88 + offsetY}" fill="none" stroke="#26231F" stroke-width="3.6" stroke-linecap="round"/><path d="M72 ${106 + offsetY} Q80 ${97 + offsetY} 88 ${105 + offsetY}" fill="none" stroke="#26231F" stroke-width="4.2" stroke-linecap="round"/><path d="M106 ${104 + offsetY} Q114 ${95 + offsetY} 122 ${103 + offsetY}" fill="none" stroke="#26231F" stroke-width="4.2" stroke-linecap="round"/><path d="M96 ${108 + offsetY} Q99 ${111 + offsetY} 95 ${113 + offsetY}" fill="none" stroke="#D59A78" stroke-width="2.4" stroke-linecap="round"/><path d="M79 ${117 + offsetY} Q96 ${121 + offsetY} 113 ${115 + offsetY} C113 ${134 + offsetY} 81 ${136 + offsetY} 79 ${117 + offsetY} Z" fill="#6E2C24" stroke="#26231F" stroke-width="3.6" stroke-linejoin="round"/>${teethMarkup}<path d="M86 ${128 + offsetY} Q96 ${122 + offsetY} 106 ${127 + offsetY} C103 ${133 + offsetY} 90 ${134 + offsetY} 86 ${128 + offsetY} Z" fill="#E87A6D"/></g>`;
      }
      if (!isGirl) {
        const boyBody = `<g clip-path="url(#${uid}_clip)"><path d="M40 162 Q46 142 64 144 L66 184 L38 184 Z" fill="#8B965E" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round"/><path d="M52 186 C54 156 68 144 96 144 C124 144 138 156 142 186 Z" fill="#FAF6EC" stroke="#26231F" stroke-width="5" stroke-linejoin="round"/><path d="M62 149 C66 160 66 173 63 186 L74 186 C76 172 76 158 72 146 Z" fill="#F5C242" stroke="#26231F" stroke-width="4.2" stroke-linejoin="round"/><path d="M120 147 C124 159 125 172 123 186 L134 186 C135 171 134 158 129 149 Z" fill="#F5C242" stroke="#26231F" stroke-width="4.2" stroke-linejoin="round"/><path d="M90 156 L102 156 L108 186 L86 186 Z" fill="#C94A38" stroke="#26231F" stroke-width="4.2" stroke-linejoin="round"/><path d="M77 145 L95 159 L86 164 L71 151 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="4" stroke-linejoin="round"/><path d="M115 145 L97 159 L106 164 L121 151 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="4" stroke-linejoin="round"/><rect x="90" y="152" width="12" height="10" rx="4" fill="#C94A38" stroke="#26231F" stroke-width="3.6"/></g>`;
        let boyHands = '';
        if (mood === 'thinking') {
          boyHands = `<g class="hk-think-hand" clip-path="url(#${uid}_clip)"><path d="M88 185 L88 158 C88 150 93 145 97 147 C99 148 100 151 100 154 L106 144 C109 140 115 143 113 149 L106 161 C111 162 113 168 109 173 L105 186 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/></g>`;
        } else if (mood === 'excited') {
          boyHands = `<g class="hk-cheer-left"><path d="M68 178 C64 166 72 156 83 158 C92 159 95 168 92 178 C89 185 73 186 68 178 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.6" stroke-linejoin="round"/><path d="M75 162 C76 166 79 167 82 164" fill="none" stroke="#D59A78" stroke-width="2.5" stroke-linecap="round"/></g><g class="hk-cheer-right"><path d="M123 158 C122 142 132 133 143 136 C152 139 154 150 149 161 C145 169 131 170 124 164 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.6" stroke-linejoin="round"/><path d="M130 144 C134 147 139 147 143 144" fill="none" stroke="#D59A78" stroke-width="2.6" stroke-linecap="round"/></g>`;
        }
        return `<svg viewBox="0 0 200 200" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Maskot Laki-laki Hikmahku Hub (${mood})"><defs><clipPath id="${uid}_clip"><circle cx="94" cy="112" r="74"/></clipPath></defs><circle class="hk-bg-circle" cx="94" cy="112" r="74" fill="${bgCircleColor}"/><circle cx="116" cy="94" r="34" fill="#FFFFFF" opacity="0.14" clip-path="url(#${uid}_clip)"/>${boyBody}<g class="hk-head-group"><circle cx="46" cy="115" r="12.5" fill="#FCD5B5" stroke="#26231F" stroke-width="5"/><path d="M43 112 Q47 115 44 119" fill="none" stroke="#D59A78" stroke-width="2.6" stroke-linecap="round"/><circle cx="139" cy="107" r="11.5" fill="#FCD5B5" stroke="#26231F" stroke-width="5"/><path d="M137 104 Q141 107 138 111" fill="none" stroke="#D59A78" stroke-width="2.6" stroke-linecap="round"/><path d="M51 98 C50 67 74 52 98 54 C124 56 139 76 138 106 C137 132 117 149 94 149 C70 149 52 131 51 98 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="5.2" stroke-linejoin="round"/><path d="M48 104 C38 96 36 79 44 68 C42 54 54 41 68 42 C77 31 99 30 110 41 C124 39 138 51 137 66 C144 74 144 88 136 96 C133 84 126 75 117 69 C107 82 88 89 68 91 C61 92 55 98 48 104 Z" fill="#26231F" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M68 53 Q82 47 94 52" fill="none" stroke="#47423B" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>${renderFaceFeatures(4, mood === 'thinking' ? -3 : 0)}</g>${boyHands}${mood === 'thinking' ? thoughtBubble : goldenRays}${mood === 'excited' ? leftSparks : ''}</svg>`;
      }
      let girlHands = '';
      if (mood === 'thinking') {
        girlHands = `<g class="hk-think-hand" clip-path="url(#${uid}_clip)"><path d="M72 188 C74 170 84 162 96 165 C106 168 109 178 106 188 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="4.6" stroke-linejoin="round"/><path d="M88 172 L86 156 C86 150 91 146 95 149 L97 153 L105 141 C109 136 115 140 112 146 L105 159 C110 161 112 167 107 172 C102 176 92 177 88 172 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/></g>`;
      } else if (mood === 'excited') {
        girlHands = `<g clip-path="url(#${uid}_clip)"><path d="M58 188 C60 172 72 166 84 170 L82 188 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round"/><path d="M132 188 C130 172 118 166 106 170 L108 188 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="4.5" stroke-linejoin="round"/></g><g class="hk-cheer-left"><path d="M62 164 C60 151 71 144 82 148 C90 151 92 161 87 170 C81 177 65 175 62 164 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.6" stroke-linejoin="round"/><path d="M69 154 C72 157 76 157 80 155" fill="none" stroke="#D59A78" stroke-width="2.4" stroke-linecap="round"/></g><g class="hk-cheer-right"><path d="M128 164 C130 151 119 144 108 148 C100 151 98 161 103 170 C109 177 125 175 128 164 Z" fill="#FCD5B5" stroke="#26231F" stroke-width="4.6" stroke-linejoin="round"/><path d="M121 154 C118 157 114 157 110 155" fill="none" stroke="#D59A78" stroke-width="2.4" stroke-linecap="round"/></g>`;
      }
      return `<svg viewBox="0 0 200 200" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Maskot Perempuan Hikmahku Hub (${mood})"><defs><clipPath id="${uid}_clip"><circle cx="94" cy="112" r="74"/></clipPath></defs><circle class="hk-bg-circle" cx="94" cy="112" r="74" fill="${bgCircleColor}"/><circle cx="116" cy="94" r="34" fill="#FFFFFF" opacity="0.14" clip-path="url(#${uid}_clip)"/><g class="hk-head-group"><g clip-path="url(#${uid}_clip)"><path d="M36 186 C40 154 47 132 50 112 C50 68 70 50 95 50 C121 50 140 68 140 112 C143 132 150 154 154 186 Z" fill="#FFFFFF" stroke="#26231F" stroke-width="5.2" stroke-linejoin="round"/><path d="M95 151 L95 186" stroke="#DED6CA" stroke-width="3" stroke-linecap="round"/><path d="M40 166 Q95 190 150 166" fill="none" stroke="#C94A38" stroke-width="4.5" stroke-linecap="round"/></g><path d="M48 118 C42 120 35 117 37 112 C43 107 47 97 49 85 C52 60 72 48 95 48 C119 48 139 61 142 86 C144 98 148 106 154 111 C156 116 149 119 142 117" fill="#FFFFFF" stroke="#26231F" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 90 C57 66 74 55 95 55 C116 55 133 66 136 90" fill="none" stroke="#C94A38" stroke-width="3.2" stroke-linecap="round"/><path d="M58 106 C58 78 74 64 95 64 C116 64 132 78 132 106 C132 133 116 149 95 149 C74 149 58 133 58 106 Z" fill="#FCD5B5" stroke="#E7C1AB" stroke-width="2.2"/><path d="M55 107 Q55 94 61 86 Q64 76 74 72 Q84 65 95 67 Q106 65 116 72 Q126 76 129 86 Q135 94 135 107" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/><path d="M57 104 Q61 95 66 91 Q69 81 78 78 Q86 71 95 73 Q104 71 112 78 Q121 81 124 91 Q129 95 133 104" fill="none" stroke="#E5D9CC" stroke-width="2.2" stroke-linecap="round"/>${renderFaceFeatures(4, mood === 'thinking' ? -4 : 0)}</g>${girlHands}${mood === 'thinking' ? thoughtBubble : goldenRays}${mood === 'excited' ? leftSparks : ''}</svg>`;
    }

interface HikmahkuMascotProps {
  character?: MascotCharacter;
  mood?: MascotMood;
  className?: string;
}

export const HikmahkuMascot: React.FC<HikmahkuMascotProps> = ({
  character = 'boy',
  mood = 'happy',
  className = 'h-24 w-24'
}) => {
  const svgMarkup = useMemo(
    () => buildHikmahkuMascotSVG(character, mood),
    [character, mood]
  );

  return (
    <div
      key={`${character}-${mood}`}
      className={`mascot-pop inline-flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      <div
        className="mascot-idle h-full w-full"
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    </div>
  );
};
