import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  CheckoutService,
  GatewayCheckout,
  GatewayReturnPayload,
  GatewayVerification,
  PaymentMethods,
  PaymentProvider,
  SimulatedOutcome,
} from '@/types/api';

/** API calls for the shared hotel/taxi/bus checkout, shaped for <PaymentPanel actions>. */
export function checkoutActions<TBooking>(service: CheckoutService, reference: string) {
  return {
    methods: async (): Promise<PaymentMethods> =>
      (await api.get<ApiData<PaymentMethods>>(endpoints.paymentMethods)).data,
    start: async (provider: PaymentProvider): Promise<GatewayCheckout> =>
      (await api.post<ApiData<GatewayCheckout>>(endpoints.checkout.start(service, reference), { provider })).data,
    verify: async (payload: GatewayReturnPayload): Promise<GatewayVerification<TBooking>> =>
      (
        await api.post<ApiData<GatewayVerification<TBooking>>>(
          endpoints.checkout.verify(service, reference),
          payload,
        )
      ).data,
    demo: async (): Promise<TBooking> =>
      (await api.post<ApiData<TBooking>>(endpoints.checkout.demo(service, reference))).data,
    simulate: async (outcome: SimulatedOutcome, transactionReference: string): Promise<GatewayVerification<TBooking>> =>
      (
        await api.post<ApiData<GatewayVerification<TBooking>>>(endpoints.checkout.simulate(service, reference), {
          outcome,
          transactionReference,
        })
      ).data,
  };
}
