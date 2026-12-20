import { describe, expect, it } from 'vitest'
import { TriggerContact, fingertipGap } from '../src/finger-contact'
import type { FingerCurls } from '../src/tracking'

// Rounded, palm-relative observations from two real MediaPipe captures.
// The ambiguous frames occurred while opening a fist and turning a hand.
const transition: FingerCurls = [.19, .77, .92, .95, .91]
const blurred: FingerCurls = [.15, .32, .45, .43, .16]
const gathered: FingerCurls = [.43, .68, .75, .76, .73]
const circle: FingerCurls = [.50, .82, .11, .09, .11]

describe('fingertip contact', () => {
  it('stops a held trigger as soon as depth clearly separates two projected tips', () => {
    const contact = new TriggerContact()
    expect(contact.update(.65, circle, 1)).toBe(false)
    expect(contact.update(fingertipGap(.24,.1),circle,68)).toBe(true)
    expect(contact.update(fingertipGap(.33,.14),circle,135)).toBe(true)
    expect(contact.update(fingertipGap(.34,.27),circle,202)).toBe(false)
    expect(contact.ready).toBe(false)
    expect(contact.update(.18,circle,269)).toBe(false)
  })

  it('respects the projected gap if depth is missing and rejects corrupt numbers', () => {
    expect(fingertipGap(.26)).toBe(.26)
    expect(fingertipGap(.22,.11)).toBe(.22)
    expect(fingertipGap(.24,-.41)).toBeUndefined()
    expect(fingertipGap(.25,Number.NaN)).toBeUndefined()
    expect(fingertipGap(Infinity)).toBeUndefined()
  })

  it.each([transition,blurred].map(curls=>({curls})))('an incomplete closure needs consecutive evidence', ({curls}) => {
    const contact = new TriggerContact()
    expect(contact.update(.80,curls,0)).toBe(false)
    expect(contact.update(.21,curls,66)).toBe(false)
    expect(contact.update(.56,curls,133)).toBe(false)
    expect(contact.update(.23,curls,200)).toBe(false)
    expect(contact.update(.23,curls,410)).toBe(false)
    expect(contact.update(.23,curls,477)).toBe(true)
    contact.reset()
    expect(contact.update(.23,curls,543)).toBe(false)
    expect(contact.ready).toBe(false)
  })

  it('fires on the first clear index pinch, including a loose fist and a partly occluded hand', () => {
    for (const pose of [gathered,circle,undefined]){
      const contact = new TriggerContact()
      expect(contact.update(.88,pose,0)).toBe(false)
      expect(contact.update(.25,pose,66)).toBe(true)
      expect(contact.update(.48,pose,132)).toBe(true)
      expect(contact.update(.57,pose,198)).toBe(false)
      expect(contact.update(.08,blurred,264)).toBe(true)
    }
  })
})
