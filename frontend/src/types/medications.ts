export type Status = 'pending' | 'taken' | 'missed';
export interface MedicationInput {
    name: string;
    dosage: string;
    instructions: string;
    start_date: string;
    end_date: string;
    schedule: string[];
}
export interface Medication extends MedicationInput {
    id: number;
}
export interface Intake {
    id: number;
    medication_id: number;
    scheduled_at: string;
    status: Status;
    taken_at: string | null;
    name: string;
    dosage: string;
}
export interface Summary {
    planned: number;
    taken: number;
    missed: number;
    unmarked: number;
    rate: number | null;
}
export interface Analytics extends Summary {
    daily: (Summary & {
        date: string;
    })[];
    by_medication: (Summary & {
        name: string;
    })[];
}
