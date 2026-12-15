#!/usr/bin/env node
// Zero-dependency Standard MIDI (.mid) and MusicXML (.musicxml) inspector.
// Usage: node scripts/inspect-midi.mjs <path-to-mid-or-musicxml>
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const pitchName = (n) => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`

function readVlq(buf, offset) {
  let value = 0
  let pos = offset
  while (pos < buf.length) {
    const b = buf[pos++]
    value = (value << 7) | (b & 0x7f)
    if ((b & 0x80) === 0) break
  }
  return { value, next: pos }
}

function inspectMidi(filePath) {
  const buf = readFileSync(filePath)
  if (buf.subarray(0, 4).toString('ascii') !== 'MThd') {
    throw new Error('Not a valid Standard MIDI File (missing MThd header)')
  }
  const format = buf.readUInt16BE(8)
  const numTracks = buf.readUInt16BE(10)
  const division = buf.readUInt16BE(12)

  console.log(`File:   ${filePath}`)
  console.log(`Bytes:  ${buf.length}`)
  console.log(`Format: SMF Format ${format}`)
  console.log(`Tracks: ${numTracks}`)
  console.log(`PPQ:    ${division}`)

  let pos = 8 + buf.readUInt32BE(4)
  let totalNotes = 0

  for (let t = 0; t < numTracks && pos < buf.length; t++) {
    const tag = buf.subarray(pos, pos + 4).toString('ascii')
    const len = buf.readUInt32BE(pos + 4)
    pos += 8
    const end = Math.min(buf.length, pos + len)
    if (tag !== 'MTrk') {
      pos = end
      continue
    }

    let p = pos
    let runningStatus = 0
    let noteOns = 0
    let minPitch = 128
    let maxPitch = -1
    let trackName = ''
    const tempos = []
    const timeSigs = []

    while (p < end) {
      const delta = readVlq(buf, p)
      p = delta.next
      if (p >= end) break
      let status = buf[p]
      if (status < 0x80) {
        status = runningStatus
      } else {
        p++
        if (status < 0xf0) runningStatus = status
      }

      if (status === 0xff) {
        const metaType = buf[p++]
        const vlq = readVlq(buf, p)
        p = vlq.next
        const data = buf.subarray(p, p + vlq.value)
        if (metaType === 0x03) trackName = data.toString('utf8')
        if (metaType === 0x51 && data.length === 3) {
          const usPerBeat = (data[0] << 16) | (data[1] << 8) | data[2]
          tempos.push(Math.round((60_000_000 / usPerBeat) * 10) / 10)
        }
        if (metaType === 0x58 && data.length >= 2) {
          timeSigs.push(`${data[0]}/${1 << data[1]}`)
        }
        p += vlq.value
      } else if (status === 0xf0 || status === 0xf7) {
        const vlq = readVlq(buf, p)
        p = vlq.next + vlq.value
      } else {
        const kind = status & 0xf0
        const dataLen = kind === 0xc0 || kind === 0xd0 ? 1 : 2
        if (kind === 0x90) {
          const note = buf[p]
          const vel = buf[p + 1]
          if (vel > 0) {
            noteOns++
            if (note < minPitch) minPitch = note
            if (note > maxPitch) maxPitch = note
          }
        }
        p += dataLen
      }
    }

    totalNotes += noteOns
    const range = noteOns > 0 ? `${pitchName(minPitch)}–${pitchName(maxPitch)} (MIDI ${minPitch}–${maxPitch})` : 'none'
    const meta = [
      trackName ? `name="${trackName}"` : null,
      timeSigs.length ? `timeSig=${timeSigs.join(',')}` : null,
      tempos.length ? `bpm=${tempos.join(',')}` : null,
    ].filter(Boolean).join(' · ')
    console.log(`  Track ${t}: ${noteOns} note-ons · range=${range}${meta ? ` · ${meta}` : ''}`)
    pos = end
  }
  console.log(`Total sounding note-ons: ${totalNotes}`)
}

function inspectMusicXml(filePath) {
  const xml = readFileSync(filePath, 'utf8')
  const measures = [...xml.matchAll(/<measure\b[^>]*\bnumber="([^"]+)"/g)].map((m) => m[1])
  const uniqueMeasures = new Set(measures)
  const staves = [...xml.matchAll(/<staves>(\d+)<\/staves>/g)].map((m) => Number(m[1]))
  const pitchedNotes = (xml.match(/<pitch>/g) ?? []).length
  const rests = (xml.match(/<rest\b/g) ?? []).length
  const tieStops = (xml.match(/<tie\s+type="stop"/g) ?? []).length

  console.log(`File:           ${filePath}`)
  console.log(`Bytes:          ${Buffer.byteLength(xml, 'utf8')}`)
  console.log(`Measures:       ${uniqueMeasures.size}`)
  console.log(`Staves:         ${staves.length ? Math.max(...staves) : 1}`)
  console.log(`Pitched notes:  ${pitchedNotes} (tied continuations: ${tieStops})`)
  console.log(`Rests:          ${rests}`)
}

const target = process.argv[2]
if (!target) {
  console.error('Usage: node scripts/inspect-midi.mjs <file.mid | file.musicxml>')
  process.exit(1)
}
const ext = extname(target).toLowerCase()
if (ext === '.mid' || ext === '.midi') inspectMidi(target)
else if (ext === '.musicxml' || ext === '.xml') inspectMusicXml(target)
else {
  console.error(`Unsupported extension "${ext}". Pass a .mid or .musicxml file.`)
  process.exit(1)
}
