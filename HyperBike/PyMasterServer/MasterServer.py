#!/usr/bin/python
# Copyright (c) 2001-2004 Twisted Matrix Laboratories.
# See LICENSE for details.

#

from twisted.internet.protocol import Protocol, Factory, DatagramProtocol
from twisted.internet import reactor
from twisted.internet.task import LoopingCall
from twisted.protocols import basic 
from sqlalchemy import *
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

import struct
from datetime import *

Base = declarative_base()

class UserTrackTime(Base):
    __tablename__ = 'UserTrackTime'
    
    ID = Column(Integer, primary_key=True)

    userID = Column(Integer)
    trackID = Column(Integer)
    bestLapTicks = Column(Integer)
    totalTicks = Column(Integer)
    position = Column(Integer)
    
    def __init__(
                 self, 
                 userID, 
                 trackID, 
                 bestLapTicks,
                 totalTicks,
                 position
                 ):
        self.userID = userID
        self.trackID =  trackID
        self.bestLapTicks = bestLapTicks
        self.totalTicks = totalTicks
        self.position = position
        
    def __repr__(self):
        return "<GameStat('%s','%s', '%s')>" % (self.ID, self.userID, self.trackID, self.bestLapTicks, self.totalTicks, self.position)

class UserAccount(Base):
    __tablename__ = 'UserAccount'
    
    ID = Column(Integer, primary_key=True)
    points = Column(Integer)
    
    def __init__(
                 self, 
                 points, 
                 ):
        self.points = points
        
    def __repr__(self):
        return "<GameStat('%s','%s', '%s')>" % (self.ID, self.points)

class CrashLog(Base):
    __tablename__ = 'CrashLog'
    
    ID = Column(Integer, primary_key=True)
    profileName = Column(String(length=80))
    log = Column(Text())
    timeEntered = Column(DateTime)
    
    def __init__(self, log, timeEntered):
        self.timeEntered = timeEntered
        self.log = log

### Protocol Implementation

MasterServerMessageID = [
    'Noop',
    'sendAnonStats',
    'getDonorList',
    'getWinnerList',
    'sendCrashLog'
    ]

pongs = []

class UDPSenderProtocol(DatagramProtocol):
	def startProtocol(self):
		print 'starting udp protocol'
		self.loopObj = LoopingCall(self.checkForPongs)
		self.loopObj.start(1,now=False)

	def checkForPongs(self):
		for pongDest in pongs:
			print 'WRITING TO',pongDest
			self.transport.write("PONG", pongDest)
			self.transport.write("PONG", pongDest)
			self.transport.write("PONG", pongDest)
			self.transport.write("PONG", pongDest)
			self.transport.write("PONG", pongDest)
		del pongs[:]

udpSenderProtocol = UDPSenderProtocol()

def addCustomPong(ip):
    pongs.append((ip,5807))

# This is just about the simplest possible protocol
class StatReceiver(basic.LineReceiver):

    def connectionMade(self):
        #Try to sent UDP packets to this person on port 5807
        print 'CONNECTION MADE WITH ',self.transport.getPeer().host
        if self.transport.getPeer().host == '192.168.2.1':
            reactor.resolve('ucfpawn.homelinux.com').addCallback(addCustomPong)
        else:
            pongs.append((self.transport.getPeer().host,5807))

    def lineReceived(self, line):
        print 'Line Received',line
        f = getattr(self, MasterServerMessageID[ord(line[0])])
        f(line[1:])
        
    def sendAnonStats(self,line):
        result = list(struct.unpack_from('80s20i20iiiBBBiiBf', line))
        for index in xrange(0,len(result)):
            print type(result[index])
            if type(result[index])==type(str()):
                result[index] = result[index].rstrip('\x00')
            print result[index]
        print result
        currentTime = datetime.now()
        mySession = mySessionMaker()
        
        gameStat = GameStat(result[0],currentTime,result[41:])
        mySession.add(gameStat)
        mySession.commit();
        
        print len(result)
        print result[1:21]
        print result[21:41]
        selfTeamStats = TeamStat(gameStat.ID,True,result[1:21])
        mySession.add(selfTeamStats)
        enemyTeamStats = TeamStat(gameStat.ID,False,result[21:41])
        mySession.add(enemyTeamStats)
        mySession.commit()
        
        print 'GameStat ID',gameStat.ID
        #self.transport.write(line)
        mySession.close()

    def getDonorList(self,line):
        mySession = mySessionMaker()
        
        line = str('')

        recentDonors = mySession.query(Donor).order_by(Donor.timeEntered)[0:10]
        line = line + struct.pack('i',len(recentDonors))
        for donor in recentDonors:
            line = line + struct.pack('32si',str(donor.donorName),donor.amountDonated)
            
        topDonors = mySession.query(Donor).order_by(Donor.amountDonated)[0:10]
        line = line + struct.pack('i',len(topDonors))
        for donor in topDonors:
            line = line + struct.pack('32si',str(donor.donorName),donor.amountDonated)

        print line
        self.transport.write(line)
        mySession.close()

    def getWinnerList(self,line):
        mySession = mySessionMaker()
        
        line = str('')

        recentWinners = mySession.query(Winner).order_by(Winner.timeEntered)[0:10]
        line = line + struct.pack('i',len(recentWinners))
        for winner in recentWinners:
            line = line + struct.pack('32si',str(winner.winnerName),winner.difficulty)

        self.transport.write(line)
        mySession.close()

    def sendCrashLog(self,line):
        currentTime = datetime.now()
        
        mySession = mySessionMaker()
        
        crashLog = CrashLog(line,currentTime)
        mySession.add(crashLog)
        mySession.commit();
        
        print 'CrashLog ID',crashLog.ID
        #self.transport.write(line)
        mySession.close()

def main():
    global SQLEngine
    SQLEngine = create_engine('sqlite:///mydb.db', echo=True)
    #SQLEngine = create_engine('postgres://pawn:LLcoolJJ@localhost/UHCGameStats', echo=True)

    global mySessionMaker
    mySessionMaker = sessionmaker(bind=SQLEngine)
    
    Base.metadata.create_all(SQLEngine)
    
    t = reactor.listenUDP(0, udpSenderProtocol)
    f = Factory()
    f.protocol = StatReceiver
    #f.protocol.setLineMode()
    reactor.listenTCP(6806, f)
    reactor.run()

if __name__ == '__main__':
    main()
