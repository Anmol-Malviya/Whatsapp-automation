import { describe, it, expect } from 'vitest';
import { structuredAIOutputSchema } from '@adhritverse/shared';
import { CustomerStage, IntentCategory } from '@adhritverse/types';
import { chunkText } from '../modules/rag/rag.service';

describe('Adhritverse Server Core', () => {
  it('validates structured AI output with Zod', () => {
    const valid = structuredAIOutputSchema.parse({
      intent: IntentCategory.SERVICE_ENQUIRY,
      customer_stage: CustomerStage.DISCOVERING,
      extracted_entities: { service: 'Website Development' },
      response: 'Namaste! Aapko kis type ki website chahiye?',
      required_action: null,
      lead_update: { requiredService: 'Website Development' },
      escalation_required: false,
    });
    expect(valid.intent).toBe(IntentCategory.SERVICE_ENQUIRY);
    expect(valid.escalation_required).toBe(false);
  });

  it('chunks knowledge text with overlap', () => {
    const text = 'A'.repeat(1500);
    const chunks = chunkText(text, 800, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].length).toBe(800);
  });
});
