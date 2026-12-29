export const aspects = [
  ['impact', 'Personal Impact', 25, 'How did it feel to watch? A good laugh, a moment of dread or a scene you keep replaying all count.'],
  ['story', 'Screenplay & Story', 20, 'How well did the film unfold its story or ideas through characters, dialogue or what it left unsaid?'],
  ['direction', 'Direction & Pacing', 15, 'How well did it all come together? Did the atmosphere, editing and rhythm suit the film, even in its quietest moments?'],
  ['cinematography', 'Cinematography', 15, 'What did the images tell you? How did the framing, light, colour and camera movement draw you in?'],
  ['acting', 'Acting', 15, 'Did you believe the characters? A glance, the chemistry between actors or a voice alone can carry a scene.'],
  ['sound', 'Sound & Music', 10, 'How did music, everyday sounds or a sudden silence shape the way a scene felt?'],
] as const

export type Aspect = typeof aspects[number][0]
export type Scores = Partial<Record<Aspect, number>>
export type RatingInput = {score: number | null; aspects?: never} | {aspects: Scores; score?: never}

export function weighted(scores: Scores) {
  let sum = 0, total = 0
  for (const [key,,weight] of aspects) {
    const value = scores[key]
    if (value === undefined) continue
    sum += Math.round(value * 10) * weight
    total += weight
  }
  return total ? Math.round(sum / total) / 10 : null
}

export function perfect(score: number | null, parts?: Scores | null) {
  return score === 10 && (!parts || Object.values(parts).every(value => value === 10))
}

export function sameParts(a?: Scores | null, b?: Scores | null) {
  return aspects.every(([key]) => a?.[key] === b?.[key])
}
