"""Synthetic sample data for the educational demonstration. Never deletes data."""
import argparse
from datetime import datetime, timedelta
from app.database import Base, engine, SessionLocal
from app.main import generate_schedule
from app.models import Medication, Intake


def main():
    parser = argparse.ArgumentParser(description='Создать демонстрационные назначения в пустой базе')
    parser.add_argument('--now', default=datetime.now().isoformat(timespec='seconds'))
    now = datetime.fromisoformat(parser.parse_args().now)
    if now.tzinfo is not None:
        parser.error('Укажите локальное время без часового смещения')
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.query(Medication).first():
            print('Данные уже есть. Демонстрационное заполнение отменено.')
            return
        examples = [
            ('Препарат А', '1 таблетка', ['08:00', '20:00'], 'Демонстрационное назначение'),
            ('Препарат Б', '1 капсула', ['10:00'], 'Демонстрационное назначение'),
            ('Препарат В', '1 таблетка', ['14:00'], 'Демонстрационное назначение'),
        ]
        for name, dosage, schedule, instructions in examples:
            med = Medication(name=name, dosage=dosage, instructions=instructions,
                start_date=now.date()-timedelta(days=6), end_date=now.date()+timedelta(days=7), schedule=schedule)
            db.add(med)
            db.flush()
            generate_schedule(db, med)
        db.flush()
        rows = db.query(Intake).order_by(Intake.scheduled_at, Intake.id).all()
        for i, row in enumerate(rows):
            if row.scheduled_at > now:
                continue
            if row.scheduled_at.date() == now.date():
                if row.scheduled_at.hour >= 14:
                    continue
                row.status = 'taken'
            elif i in (5, 12, 14, 21):
                row.status = 'missed'
            elif i == 17:
                continue
            else:
                row.status = 'taken'
            if row.status == 'taken':
                row.taken_at = min(row.scheduled_at+timedelta(minutes=3), now)
        db.commit()
        print('Созданы 3 синтетических назначения и история приёма.')

if __name__ == '__main__':
    main()
