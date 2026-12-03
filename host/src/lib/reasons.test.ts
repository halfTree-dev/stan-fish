import { describe, expect, it } from 'vitest'
import { ALERT_REASONS, reasonText } from './reasons'

describe('reasonText', () => {
  it('translates known reasons', () => {
    expect(reasonText('rejected by lower')).toBe('下位机拒绝了控制申请')
    expect(reasonText('no obey within timeout')).toMatch(/6000ms/)
  })

  it('unwraps broker refusals', () => {
    expect(reasonText('refused by broker: Connection refused: Bad username or password')).toBe(
      'broker 拒绝了连接：Connection refused: Bad username or password',
    )
  })

  it('passes unknown reasons through', () => {
    expect(reasonText('something new')).toBe('something new')
  })

  it('lists the reasons that must interrupt the operator', () => {
    expect([...ALERT_REASONS].sort()).toEqual(['lower betrayed', 'no obey within timeout', 'rejected by lower'])
  })
})
