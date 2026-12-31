//
// blocking_tcp_echo_server.cpp
// ~~~~~~~~~~~~~~~~~~~~~~~~~~~~
//
// Copyright (c) 2003-2010 Christopher M. Kohlhoff (chris at kohlhoff dot com)
//
// Distributed under the Boost Software License, Version 1.0. (See accompanying
// file LICENSE_1_0.txt or copy at http://www.boost.org/LICENSE_1_0.txt)
//

#include <cstdlib>
#include <iostream>
#include <boost/bind.hpp>
#include <boost/smart_ptr.hpp>
#include <boost/asio.hpp>
#include <boost/thread.hpp>

#include <string>
using namespace std;

using boost::asio::ip::tcp;
using boost::asio::ip::udp;

const int max_length = 1024;

typedef boost::shared_ptr<tcp::socket> socket_ptr;

boost::asio::io_context *io_service = NULL;

void session(socket_ptr sock)
{
    string ipaddressString = sock->remote_endpoint().address().to_string();
    cout << "Got connection from " << ipaddressString << ", trying to send message back...\n";
    for (;;)
    {
        try
        {
        udp::socket s(*io_service, udp::endpoint(udp::v4(), 0));

        udp::resolver resolver(*io_service);
        auto results = resolver.resolve(udp::v4(), ipaddressString.c_str(), "6805");
        auto iterator = results.begin();

        using namespace std; // For strlen.
        char request[max_length];
        sprintf(request,"PONG");
        size_t request_length = strlen(request);

        //Send 5 times, if you drop all 5 packets, fuck you
        s.send_to(boost::asio::buffer(request, request_length), *iterator);
        s.send_to(boost::asio::buffer(request, request_length), *iterator);
        s.send_to(boost::asio::buffer(request, request_length), *iterator);
        s.send_to(boost::asio::buffer(request, request_length), *iterator);
        s.send_to(boost::asio::buffer(request, request_length), *iterator);
          }
          catch (std::exception& e)
          {
            std::cerr << "Exception in UDP: " << e.what() << "\n";
            return;
          }

      char data[max_length];

        try
        {
      boost::system::error_code error;
      size_t length = sock->read_some(boost::asio::buffer(data), error);
      if (error == boost::asio::error::eof)
        break; // Connection closed cleanly by peer.
      else if (error)
        throw boost::system::system_error(error); // Some other error.

      boost::asio::write(*sock, boost::asio::buffer(data, length));
          }
          catch (std::exception& e)
          {
            std::cerr << "Exception in TCP: " << e.what() << "\n";
            return;
          }
    }
}

void server(boost::asio::io_context& io_service, short port)
{
  tcp::acceptor a(io_service, tcp::endpoint(tcp::v4(), port));
  for (;;)
  {
    socket_ptr sock(new tcp::socket(io_service));
    a.accept(*sock);
    boost::thread t(boost::bind(session, sock));
  }
}

int main(int argc, char* argv[])
{
  try
  {
    io_service = new boost::asio::io_context();

    using namespace std; // For atoi.
    server(*io_service, 6806);
  }
  catch (std::exception& e)
  {
    std::cerr << "Exception: " << e.what() << "\n";
  }

  delete io_service;

  return 0;
}
