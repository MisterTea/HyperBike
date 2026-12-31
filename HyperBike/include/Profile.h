#pragma once

#include "precomp.h"

class TrackRecord
{
public:
    int bestPlace;
    int bestTime;
};

class Profile
{
public:
    string filename;

    string playerName;
    map<string,TrackRecord> trackRecords;
    int cash;

    int handling,acceleration,topSpeed,traction,turbo;

    shared_ptr<Circuit> currentCircuit;
    int circuitTrackIndex;
    vector<pair<string,int> > playerPoints;

    vector<unsigned char> lastReplayData;

    Profile(string _filename,string _playerName);

    ~Profile();

    void init();

    void load();

    void save();
};
