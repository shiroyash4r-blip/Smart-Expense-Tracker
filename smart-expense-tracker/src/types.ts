export type TxType = 'income' | 'expense' | 'transfer'
export interface Account { id: string; name: string; bank_name: string | null; account_last4: string | null; balance: number; }
export interface Category { id: string; name: string; kind: TxType | 'both'; color: string; icon: string; }
export interface Transaction {
  id: string; user_id?: string; account_id: string | null; category_id: string | null;
  type: TxType; amount: number; description: string; transaction_date: string;
  transaction_time?: string | null; sender_name?: string | null; receiver_name?: string | null;
  sender_bank?: string | null; receiver_bank?: string | null; reference_no?: string | null;
  slip_path?: string | null; image_hash?: string | null; created_at?: string;
}
export interface SlipExtraction {
  is_bank_slip: boolean; bank: string | null; transaction_date: string | null;
  transaction_time: string | null; amount: number | null; sender_name: string | null;
  receiver_name: string | null; sender_bank: string | null; receiver_bank: string | null;
  reference_no: string | null; suggested_type: TxType | null; confidence: number;
  warnings: string[];
}
