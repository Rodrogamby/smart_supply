from machine import Timer
from network_interface import Nif
from logger import Log
from sys import print_exception

## Class for making measurements and
## keeping the Sender object 'alive'
class Worker:
    sample_rate = 2 # hz
    publish_interval = 1 # sec
    retry_cooldown = 3000 # msec

    def __init__(self, sender, meter, lcd=None):
        self.sender = sender
        self.meter = meter
        self.lcd = lcd

        self.tim  = Timer(2)

        self.cnt = 0
        self.meas = [[0,0,0,0,0,0,0,0], [0,0,0,0,0,0,0,0]]

        self.recover()

    def recover(self):
        self.tim.init(mode=Timer.ONE_SHOT,
                      period=Worker.retry_cooldown,
                      callback=self._recover)

    def poll_publish(self):
        self.tim.init(mode=Timer.ONE_SHOT,
                      period=int(1000/Worker.sample_rate),
                      callback=self._poll_publish)

    def _recover(self, t):
        if Nif.online == False:
            Log.debug('Skipping recovery. Net offline')
            self.recover()
            return
        try:
            self.sender.connect()
            self.poll_publish()
            return
        except Exception as e:
            self.recover()
            Log.debug(f'Failed to connect:\n{e}\r\n\
                    Retrying in {Worker.retry_cooldown}s...')


    def _poll_publish(self, t):
        try:
            self.sender.check_commands()
            self.measure()
            self.poll_publish()
        except Exception as e:
            #t.deinit()
            self.recover()
            Log.warn('Failed to publish.\nRecovery poller enabled...')
            print_exception(e)

    def measure(self):
        self.cnt += 1
        for k in range(len(self.meter)):
            self.meas[k][0] += self.meter[k].get_vrms()
            self.meas[k][1] += self.meter[k].get_irms()
            self.meas[k][2] += self.meter[k].get_p()
            self.meas[k][3] += self.meter[k].get_q()
            self.meas[k][4] += self.meter[k].get_s()
            self.meas[k][5] += self.meter[k].get_pf()
            self.meas[k][6] += self.meter[k].get_angle()
            self.meas[k][7] += self.meter[k].get_frequency()
        if self.cnt >= Worker.sample_rate * Worker.publish_interval:
            for k in range(len(self.meter)):
                for i in range(len(self.meas[k])):
                    self.meas[k][i] /= self.cnt
            self.publish()
            self.cnt = 0
            self.meas = [[0, 0, 0, 0, 0, 0 ,0, 0],[0, 0, 0, 0, 0, 0 ,0, 0]]

    def publish(self):
        for meter in self.meter:
            idn = meter.idn - 1
            readings = {
                "vrms": self.meas[idn][0],
                "irms": self.meas[idn][1],
                "p": self.meas[idn][2],
                "q": self.meas[idn][3],
                "s": self.meas[idn][4], 
                "pf": self.meas[idn][5], 
                "angle": self.meas[idn][6],
                "freq": self.meas[idn][7],
                "waveform": meter.waveform_capture()
            }
            self.sender.send(readings, meter.idn)
        Log.debug('Published readings.')
        if(self.lcd is not None):
            self.lcd.repaint(
                            self.meas[0][0],
                            self.meas[0][1],
                            self.meas[0][4],
                            self.meas[1][0],
                            self.meas[1][1],
                            self.meas[1][4])
