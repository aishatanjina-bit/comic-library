/* The shared vocabulary of the Live Reading Room. The interface below is the only thing the
   screens know about; swap the transport to move from this prototype to a production backend. */
export type Mode = 'silent' | 'video'
export type Reaction = 'heart' | 'star' | 'laugh' | 'gasp'
export interface Reader { id: string; name: string; bio?: string; avatar: number; sample?: boolean; rid?: string /* stays the same between visits, so a block holds */ }
/** What a reader says about being spoken to. 'together' and 'seat' are worked out, never chosen. */
export type Status = 'chat' | 'quiet' | 'away'
export type TableStatus = Status | 'together' | 'seat'
export const STATUS: Record<TableStatus, string> = { chat: 'Open to Chat', quiet: 'Quiet Reading', together: 'Reading Together', seat: 'Available Seat', away: 'Away' }
/** Private messages between two readers. Everything a pair says to each other is one of these. */
export type Packet = ({ k: 'ask'; /** may be empty */ text: string; id?: string } | { k: 'yes' } | { k: 'no' } | { k: 'msg'; id: string; text: string } | { k: 'react'; id: string; r: Reaction | null } | { k: 'sit' } | { k: 'seat-yes' } | { k: 'seat-no' } | { k: 'leave' } | { k: 'end' }) & { /** The conversation it belongs to, where the backend keeps them apart. */ c?: string; /** When it was written, by the database's clock, in UTC. */ at?: string }
export interface Session {
  id: string            // stable for one sitting
  table: number         // 0..5
  chair?: number        // 0 behind the table, 1 at its side; each belongs to whoever sits in it
  reader: Reader
  book: string          // comic id
  turned: number        // leaves turned: 0 cover, 1..6 open, 7 back cover
  live: boolean         // public session, or just someone reading quietly
  paused: boolean
  mode: Mode
  chat: boolean
  viewers: number
  since: number
  mine?: boolean
  status: Status        // chosen by the reader
  hush: boolean         // the comic is not shared: book is then ''
  asks: boolean         // private message requests are welcome
  seats: boolean        // requests for the free chair are welcome
  guest: Reader | null  // whom they read together with, after a yes
}
export interface Slip { id: string; from: string; text: string; me?: boolean; host?: boolean }
export interface TransportEvents {
  sessions(list: Session[]): void
  slip(session: string, s: Slip): void
  react(session: string, r: Reaction, me: boolean): void
  /** Something private from one reader to me. */
  packet(from: Reader, p: Packet): void
}
/** Everything a realtime backend must do. */
export interface LiveTransport {
  readonly kind: 'sample' | 'room' | 'supabase'
  open(on: TransportEvents): Promise<boolean>
  /** Announce, change or (null) end my own sitting. Always the whole state, never a delta. */
  publish(s: Session | null): void
  /** Say which session I am watching, or null. */
  watch(id: string | null): void
  say(id: string, text: string, from: string): Promise<boolean>
  react(id: string, r: Reaction): Promise<boolean>
  /** Something private for one reader. */
  tell(id: string, p: Packet): Promise<boolean | 'far'>
  /** The card others may see: my name and face, also when I am not sitting down. */
  introduce(me: Reader): void
  close(): void
}
export const TABLES = ['Doorway Table', 'Classics Table', 'Dragon Table', 'Detective Table', 'Storyteller Table', 'Traveller Table']
/** People a reader can sit down as. The number is the file name in public/people. */
export const AVATARS = ['Woman in a brown jacket', 'Man in a cream jumper', 'Woman in a brown knit top', 'Grey-haired man in tweed', 'Woman in a wool cardigan', 'Man in a dark jacket']

export const tableNo = (i: number) => `Table ${i + 1}, Ground Floor`
export const statusOf = (s: Session | null | undefined): TableStatus => !s ? 'seat' : s.paused || s.status === 'away' ? 'away' : s.guest ? 'together' : s.status
