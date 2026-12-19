import { Kafka } from 'kafkajs';
import { config } from './config.js';
import { appendLocalJsonl } from './storage.js';
let producer = null;
async function getKafkaProducer() {
    if (!producer) {
        const kafka = new Kafka({
            clientId: config.kafkaClientId,
            brokers: config.kafkaBrokers,
        });
        producer = kafka.producer();
        await producer.connect();
    }
    return producer;
}
export async function publishEvent(topic, tenantId, payload) {
    const envelope = {
        topic,
        tenant_id: tenantId,
        timestamp: new Date().toISOString(),
        payload,
    };
    if (!config.useFallback) {
        try {
            const p = await getKafkaProducer();
            await p.send({
                topic,
                messages: [
                    {
                        key: tenantId,
                        value: JSON.stringify(envelope),
                        headers: { tenant_id: tenantId },
                    },
                ],
            });
        }
        catch (err) {
            console.error(`[Kafka] Failed to publish to ${topic}:`, err);
        }
    }
    else {
        appendLocalJsonl('kafka_events', envelope);
    }
    // Relay to Gateway WebSocket hub for real-time UI updates
    try {
        await fetch(`${config.gatewayUrl}/internal/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-internal-secret': config.internalServiceSecret,
            },
            body: JSON.stringify(envelope),
        });
    }
    catch {
        // Gateway may not be running during isolated unit tests
    }
}
export async function subscribeKafkaTopic(groupId, topic, onMessage) {
    if (config.useFallback) {
        return null;
    }
    const kafka = new Kafka({
        clientId: `${config.kafkaClientId}-${groupId}`,
        brokers: config.kafkaBrokers,
    });
    const consumer = kafka.consumer({ groupId });
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: false });
    await consumer.run({
        eachMessage: async ({ message }) => {
            if (!message.value)
                return;
            const parsed = JSON.parse(message.value.toString());
            await onMessage(parsed);
        },
    });
    return consumer;
}
//# sourceMappingURL=eventBus.js.map