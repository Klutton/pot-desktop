export enum ServiceType {
    TRANSLATE = 'translate',
    RECOGNIZE = 'recognize',
    COLLECTION = 'collection',
}

// The serviceInstanceKey consists of the service name and its id, separated by @
export function createServiceInstanceKey(serviceName: string): string {
    const randomId = Math.random().toString(36).substring(2);
    return `${serviceName}@${randomId}`;
}

export function getServiceName(serviceInstanceKey: string): string {
    return serviceInstanceKey.split('@')[0];
}

export function getDisplayInstanceName(instanceName: string, serviceNameSupplier: () => string): string {
    return instanceName || serviceNameSupplier();
}

export const INSTANCE_NAME_CONFIG_KEY = 'instanceName';

export function whetherAvailableService(
    serviceInstanceKey: string,
    availableServices: Record<string, any>
): boolean {
    const serviceName = getServiceName(serviceInstanceKey);
    return availableServices?.[serviceName] !== undefined;
}
