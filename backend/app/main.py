from datetime import date, datetime, timedelta, time
from fastapi import FastAPI, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from sqlalchemy import delete
from app.database import Base, engine, get_db
from app.models import Medication, Intake
from app.schemas import MedicationCreate, MedicationOut, IntakeUpdate, IntakeOut

app = FastAPI(title='MedTrack API', version='1.0.0', description='Учебный дневник лекарственных назначений')
Base.metadata.create_all(bind=engine)

def find_med(db, med_id):
    med = db.get(Medication, med_id)
    if med is None:
        raise HTTPException(404, 'Назначение не найдено')
    return med

def generate_schedule(db, med, from_date=None):
    """Создание отдельных событий на каждый день курса."""
    day = max(med.start_date, from_date or med.start_date)
    while day <= med.end_date:
        for clock in med.schedule:
            moment = datetime.combine(day, time.fromisoformat(clock))
            db.add(Intake(medication_id=med.id, scheduled_at=moment, status='pending'))
        day += timedelta(days=1)

def intake_out(row, med):
    return IntakeOut(id=row.id, medication_id=med.id, scheduled_at=row.scheduled_at, status=row.status, taken_at=row.taken_at, name=med.name, dosage=med.dosage)

@app.get('/')
def root():
    return {'message':'MedTrack API'}

@app.get('/medications', response_model=list[MedicationOut])
def list_medications(db: Session=Depends(get_db)):
    return db.query(Medication).order_by(Medication.id).all()

@app.post('/medications', response_model=MedicationOut, status_code=201)
def create_medication(payload: MedicationCreate, db: Session=Depends(get_db)):
    med=Medication(**payload.model_dump()); db.add(med); db.flush()
    generate_schedule(db,med); db.commit(); db.refresh(med); return med

@app.put('/medications/{med_id}', response_model=MedicationOut)
def update_medication(med_id:int, payload:MedicationCreate, db:Session=Depends(get_db)):
    med=find_med(db,med_id)
    # Расписание нельзя менять после отметок: сохраняем согласованность истории.
    if db.query(Intake).filter(Intake.medication_id==med_id, Intake.status!='pending').first():
        raise HTTPException(409,'Нельзя менять назначение с отмеченными приёмами. История сохранена.')
    db.execute(delete(Intake).where(Intake.medication_id==med_id))
    for key,value in payload.model_dump().items(): setattr(med,key,value)
    generate_schedule(db,med); db.commit(); db.refresh(med); return med

@app.delete('/medications/{med_id}', status_code=204)
def delete_medication(med_id:int, db:Session=Depends(get_db)):
    med=find_med(db,med_id)
    if db.query(Intake).filter(Intake.medication_id==med_id, Intake.status!='pending').first():
        raise HTTPException(409,'Нельзя удалять назначение с отмеченными приёмами.')
    db.execute(delete(Intake).where(Intake.medication_id==med_id)); db.delete(med); db.commit()
    return Response(status_code=204)

@app.get('/intakes', response_model=list[IntakeOut])
def list_intakes(start:date, end:date, db:Session=Depends(get_db)):
    if not 0 <= (end-start).days <= 366: raise HTTPException(422,'Некорректный диапазон дат')
    rows=db.query(Intake,Medication).join(Medication,Intake.medication_id==Medication.id).filter(Intake.scheduled_at>=datetime.combine(start,time.min),Intake.scheduled_at<=datetime.combine(end,time.max)).order_by(Intake.scheduled_at,Intake.id).all()
    return [intake_out(r,m) for r,m in rows]

@app.patch('/intakes/{intake_id}', response_model=IntakeOut)
def update_intake(intake_id:int, payload:IntakeUpdate, db:Session=Depends(get_db)):
    row=db.get(Intake,intake_id)
    if row is None: raise HTTPException(404,'Приём не найден')
    if payload.status=='missed' and row.scheduled_at>payload.now: raise HTTPException(422,'Время приёма ещё не наступило')
    if payload.status=='taken' and row.scheduled_at.date()>payload.now.date(): raise HTTPException(422,'Нельзя отметить будущий день')
    row.status=payload.status; row.taken_at=payload.now if payload.status=='taken' else None
    db.commit(); db.refresh(row); return intake_out(row,find_med(db,row.medication_id))

def summarize(rows, now):
    eligible=[r for r in rows if r.scheduled_at<=now or r.status=='taken']
    taken=sum(r.status=='taken' for r in eligible)
    missed=sum(r.status=='missed' for r in eligible)
    unmarked=len(eligible)-taken-missed
    return {'planned':len(eligible),'taken':taken,'missed':missed,'unmarked':unmarked,'rate':round(100*taken/len(eligible),1) if eligible else None}

@app.get('/analytics')
def analytics(start:date,end:date,now:datetime,db:Session=Depends(get_db)):
    if now.tzinfo is not None or not 0 <= (end-start).days <= 366: raise HTTPException(422,'Некорректный период или время')
    rows=db.query(Intake).filter(Intake.scheduled_at>=datetime.combine(start,time.min),Intake.scheduled_at<=datetime.combine(end,time.max)).all()
    daily=[]; day=start
    while day<=end:
        daily.append({'date':day.isoformat(),**summarize([r for r in rows if r.scheduled_at.date()==day],now)});day+=timedelta(days=1)
    meds={m.id:m.name for m in db.query(Medication).all()}
    return {**summarize(rows,now),'daily':daily,'by_medication':[{'name':name,**summarize([r for r in rows if r.medication_id==mid],now)} for mid,name in meds.items()]}
