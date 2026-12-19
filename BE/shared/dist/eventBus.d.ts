import { Consumer } from 'kafkajs';
import { KafkaTopic } from './types.js';
export declare function publishEvent(topic: KafkaTopic, tenantId: string, payload: Record<string, unknown>): Promise<void>;
export declare function subscribeKafkaTopic(groupId: string, topic: KafkaTopic, onMessage: (envelope: {
    topic: string;
    tenant_id: string;
    timestamp: string;
    payload: Record<string, unknown>;
}) => Promise<void>): Promise<Consumer | null>;
