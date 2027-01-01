// A run of text in one color, a theme key. Without one it is dim.
export type Span = { text: string; color?: 'success' | 'warning' | 'error' | 'suggestion' | 'claude' }
export type Line = Span[]

declare module 'claude-code' {
  interface PluginState {
    'usage-meter': { lines: Shaped<Line[]> }
  }
}
