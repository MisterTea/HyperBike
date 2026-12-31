#include "precomp.h"

#include "Profile.h"

Profile::Profile(string _filename,string _playerName)
:
filename(_filename),
playerName(_playerName)
{
    init();
    load();
}

Profile::~Profile()
{
    save();
}

void Profile::init()
{
    cash=0;
    handling = acceleration = topSpeed = traction = turbo = 0;

    currentCircuit.reset();
    circuitTrackIndex=0;
}

void Profile::load()
{
    playerPoints.clear();

    Json::Value root;
    Json::Reader reader;
    ifstream infile(filename.c_str());
    if(reader.parse(infile,root)==false)
    {
        return;
    }

    cash = root["cash"].asInt();
    circuitTrackIndex = root["circuitTrackIndex"].asInt();
    handling = root["Purchases"]["Handling"].asInt();
    acceleration = root["Purchases"]["Acceleration"].asInt();
    topSpeed = root["Purchases"]["TopSpeed"].asInt();
    traction = root["Purchases"]["Traction"].asInt();
    turbo = root["Purchases"]["Turbo"].asInt();
    string circuitName = root["Circuit"].asString();
    if(circuitName==string("(null)"))
    {
        currentCircuit.reset();
    }
    else
    {
        currentCircuit = circuitMap[circuitName];
        for(Json::ValueIterator it = root["PlayerPoints"].begin();
            it != root["PlayerPoints"].end();
            it++)
        {
            playerPoints.push_back(
            pair<string,int>(it.key().asString(),(*it).asInt())
            );
        }
    }

    for(Json::ValueIterator it = root["TrackData"].begin();
        it != root["TrackData"].end();
        it++)
    {
        string trackName = it.key().asString();
        cout << it.key() << endl;

        cout << (*it).size() << endl;

        TrackRecord tr;
        tr.bestPlace = (*it)["BestPlace"].asInt();
        tr.bestTime = (*it)["BestTime"].asInt();

        trackRecords[trackName] = tr;

        //(*it)["BestPlace"] = it->second.bestPlace;
        //root["TrackData"][it->first]["BestTime"] = it->second.bestTime;
    }
}

void Profile::save()
{
    if(filename.length()==0)
    {
        return;
    }

    Json::StyledStreamWriter writer;

    Json::Value root;

    root["Cash"] = cash;
    root["circuitTrackIndex"] = circuitTrackIndex;
    root["Purchases"]["Handling"] = handling;
    root["Purchases"]["Acceleration"] = acceleration;
    root["Purchases"]["TopSpeed"] = topSpeed;
    root["Purchases"]["Traction"] = traction;
    root["Purchases"]["Turbo"] = turbo;
    if(currentCircuit)
    {
        root["Circuit"] = currentCircuit->name;
    }
    else
    {
        root["Circuit"] = "(null)";
    }

    root["TrackData"] = Json::Value(Json::objectValue);

    for(map<string,TrackRecord>::iterator it = trackRecords.begin();
        it != trackRecords.end();
        it++)
    {
        root["TrackData"][it->first] = Json::Value(Json::objectValue);
        root["TrackData"][it->first]["BestPlace"] = it->second.bestPlace;
        root["TrackData"][it->first]["BestTime"] = it->second.bestTime;
    }

    for(int a=0;a<playerPoints.size();a++)
    {
        root["PlayerPoints"][playerPoints[a].first] = playerPoints[a].second;
    }

    ofstream outfile(filename.c_str());
    writer.write(outfile,root);
}

int main_unused()
{
    Profile myaccount("Profiles/Jason.pfl","Jason");
    string trackName = string("TestTrack")+JGTL::toString(myaccount.trackRecords.size());
    myaccount.trackRecords[trackName] = TrackRecord();
    myaccount.trackRecords[trackName].bestPlace = 3;
    myaccount.trackRecords[trackName].bestTime = 60*60*4;
    myaccount.save();
    return 0;
}
