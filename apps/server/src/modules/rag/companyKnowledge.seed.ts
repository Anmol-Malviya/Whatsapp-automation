import { KnowledgeCategory } from '@adhritverse/types';
import { logger } from '../../config/logger';
import { KnowledgeDocumentModel } from './rag.model';
import { indexKnowledgeDocument } from './rag.service';

const VERIFIED_DOCUMENTS = [
  {
    title: 'Adhritverse Technologies — Company Profile',
    category: KnowledgeCategory.COMPANY_PROFILE,
    sourceName: 'adhritverse.in',
    sourceType: 'OFFICIAL_WEBSITE' as const,
    sourceUrl: 'https://adhritverse.in',
    content:
      'Adhritverse Technologies (also known as AV Technologies) is an AI-powered tech consultancy based in Vijay Nagar, Indore, Madhya Pradesh, India (founded in 2023). We offer web development, mobile applications, cybersecurity & ethical hacking, AI/ML solutions for startups, cloud & DevOps services, and UI/UX design for startups and enterprises.',
  },
  {
    title: 'Founders & Leadership — Adhritverse Technologies',
    category: KnowledgeCategory.ABOUT_ADHRITVERSE,
    sourceName: 'adhritverse.in/team',
    sourceType: 'OFFICIAL_WEBSITE' as const,
    sourceUrl: 'https://adhritverse.in/team',
    content:
      'Adhritverse Technologies Leadership:\n- Hritik Jaiswal: Founder & CEO of Adhritverse Technologies (AV Technologies).\n- Rishabh Kushwah: Co-Founder & CTO of Adhritverse Technologies (AV Technologies).',
  },
  {
    title: 'Official Services — Adhritverse Technologies',
    category: KnowledgeCategory.SERVICES,
    sourceName: 'adhritverse.in',
    sourceType: 'OFFICIAL_WEBSITE' as const,
    sourceUrl: 'https://adhritverse.in',
    content:
      'Officially offered services at Adhritverse Technologies:\n1. Web Development Services (business websites, e-commerce, custom web apps)\n2. Mobile App Development (Android, iOS, cross-platform)\n3. Cybersecurity & Ethical Hacking Services\n4. AI/ML Solutions & AI Automation for Startups\n5. Cloud & DevOps Services\n6. UI/UX Design Services',
  },
  {
    title: 'Official Contact Information — Adhritverse Technologies',
    category: KnowledgeCategory.CONTACT_DETAILS,
    sourceName: 'adhritverse.in',
    sourceType: 'OFFICIAL_WEBSITE' as const,
    sourceUrl: 'https://adhritverse.in',
    content:
      'Official Website: https://adhritverse.in\nOfficial Email: contact@adhritverse.in\nBusiness Phone / WhatsApp: +91-8462802086\nOffice Address: Vijay Nagar, Indore, Madhya Pradesh 452010, India\nWorking Hours: Monday to Saturday, 10:00 AM to 7:00 PM IST.',
  },
];

export async function seedVerifiedCompanyKnowledge(): Promise<void> {
  const count = await KnowledgeDocumentModel.countDocuments();
  if (count > 0) return;

  for (const item of VERIFIED_DOCUMENTS) {
    const doc = await KnowledgeDocumentModel.create({
      ...item,
      fileType: 'text',
      verificationStatus: 'VERIFIED',
      approvalStatus: 'APPROVED',
      lastVerifiedAt: new Date(),
    });
    await indexKnowledgeDocument(doc);
  }
  logger.info('Seeded and indexed verified Adhritverse company knowledge documents');
}
