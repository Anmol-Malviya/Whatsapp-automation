import { QuotationStatus } from '@adhritverse/types';
import { QuotationModel, ServiceModel } from './service.model';

export async function getApprovedServicePricing(serviceId?: string) {
  const filter: Record<string, unknown> = {
    isActive: true,
    approvalStatus: 'APPROVED',
  };
  if (serviceId) filter._id = serviceId;
  return ServiceModel.find(filter).sort({ startingPrice: 1 });
}

export async function getApprovedPackageDetails(serviceId: string) {
  return ServiceModel.findOne({
    _id: serviceId,
    isActive: true,
    approvalStatus: 'APPROVED',
  });
}

export async function getApprovedMinimumPrice(serviceId: string) {
  const svc = await getApprovedPackageDetails(serviceId);
  if (!svc) return null;
  return svc.minimumPrice ?? svc.startingPrice ?? null;
}

export async function calculateApprovedEstimate(serviceIds: string[]) {
  const services = await ServiceModel.find({
    _id: { $in: serviceIds },
    isActive: true,
    approvalStatus: 'APPROVED',
  });
  if (services.length === 0) return null;

  const minTotal = services.reduce(
    (sum, s) => sum + (s.minimumPrice ?? s.startingPrice ?? 0),
    0
  );
  const maxTotal = services.reduce(
    (sum, s) => sum + (s.maximumPrice ?? s.startingPrice ?? 0),
    0
  );
  return {
    currency: services[0].currency || 'INR',
    minTotal,
    maxTotal,
    services: services.map((s) => s.name),
  };
}

export async function createQuotationRequest(params: {
  leadId: string;
  conversationId?: string;
  serviceIds: string[];
  title: string;
  scopeSummary: string;
  estimatedAmount?: number;
}) {
  return QuotationModel.create({
    ...params,
    status: QuotationStatus.DRAFT,
  });
}

export async function formatApprovedPricingContext(): Promise<string> {
  const services = await getApprovedServicePricing();
  if (services.length === 0) {
    return 'No approved pricing records are currently configured in the database. Do NOT invent any prices; tell the customer that the Adhritverse team will confirm pricing.';
  }
  return services
    .map((s) => {
      const priceStr =
        s.startingPrice != null
          ? `Starting ${s.currency} ${s.startingPrice}`
          : s.minimumPrice != null
            ? `${s.currency} ${s.minimumPrice} - ${s.maximumPrice ?? 'Custom'}`
            : 'Custom quote';
      return `- ${s.name} (${s.category}): ${priceStr}. Features: ${s.features.join(', ') || s.description}`;
    })
    .join('\n');
}
