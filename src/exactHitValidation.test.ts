import { expect, it } from 'vitest'
import { clusteredInterval } from './exactHitValidation'

it('ne transforme pas les fenêtres qui se chevauchent en observations indépendantes',()=>{
  const few=[{estimate:0,weight:10},{estimate:0,weight:12}]
  const repeated=few.map(block=>({...block,weight:block.weight*5}))
  expect(clusteredInterval(few)).toEqual(clusteredInterval(repeated))
  expect(clusteredInterval(few)?.upper).toBeGreaterThan(.9)
  expect(clusteredInterval([{estimate:.5,weight:1},{estimate:-.5,weight:1}],[-1,1]))
    .toEqual({value:0,lower:-1,upper:1})
})
