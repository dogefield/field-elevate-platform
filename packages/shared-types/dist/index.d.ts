export type TradeStatus = 'pending' | 'debating' | 'approved' | 'rejected' | 'executing' | 'completed' | 'failed';
export interface Trade {
    id: string;
    status: TradeStatus;
    proposerId: string;
    createdAt: Date;
    updatedAt: Date;
    parameters: TradeParameters;
    debate?: TradeDebate;
    execution?: ExecutionDetails;
}
export interface TradeParameters {
    asset: string;
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'LIMIT';
    entryPrice: number;
    positionSizeUsd: number;
    stopLoss: {
        price: number;
        percent: number;
    };
    takeProfit: {
        price: number;
        percent: number;
    };
}
export interface TradeDebate {
    id: string;
    proposerArgument: DebateArgument;
    guardianArgument: DebateArgument;
    validatorDecision: DebateDecision;
    confidence: number;
}
export interface DebateArgument {
    role: 'PROPOSER' | 'GUARDIAN' | 'VALIDATOR';
    position: 'FOR' | 'AGAINST';
    confidence: number;
    reasoning: string;
    riskFactors?: string[];
}
export interface DebateDecision {
    verdict: 'APPROVE' | 'REJECT' | 'MODIFY';
    reasoning: string;
    modifications?: any;
}
export interface ExecutionDetails {
    orderId: string;
    executedPrice: number;
    executedAt: Date;
    slippage: number;
    fees: number;
}
export interface SystemEvent {
    id: string;
    type: string;
    timestamp: Date;
    data: any;
}
