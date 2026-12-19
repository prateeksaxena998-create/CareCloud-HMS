export declare const config: {
    useFallback: boolean;
    jwtSecret: string;
    jwtAccessTtlSeconds: number;
    jwtRefreshTtlSeconds: number;
    internalServiceSecret: string;
    gatewayUrl: string;
    databaseUrl: string;
    mongoUri: string;
    redisUrl: string;
    kafkaBrokers: string[];
    kafkaClientId: string;
    awsRegion: string;
    awsS3Bucket: string;
    awsKmsKeyId: string;
    awsAccessKeyId: string;
    awsSecretAccessKey: string;
    localDataDir: string;
};
