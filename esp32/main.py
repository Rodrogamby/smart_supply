from machine import Pin
from binascii import hexlify
from ade7953 import ADE7953
from struct import unpack
from mqtt_connection import Sender
from worker import Worker
from logger import Log
from ade7953 import ADE7953
from screen import LCD

Log.level = 1

meter1 = ADE7953.Module(1, 14, 10, i_fscale = 500/33) #CH1
meter2 = ADE7953.Module(2, 14, 9, i_fscale = 500/33) #CH2
meter1.setup()
meter2.setup()

lcd = LCD(ADE7953.Module.spi, dc=5, rst=39, cs=21)

sender = Sender()
worker = Worker(sender, [meter1, meter2], lcd)

